"use client";

import { useApp } from "./store";
import type {
  GHBlob,
  GHBranch,
  GHCommit,
  GHComment,
  GHEvent,
  GHFileContent,
  GHIssue,
  GHLabel,
  GHNotification,
  GHOrg,
  GHRelease,
  GHRepo,
  GHSearchResult,
  GHTree,
  GHTreeEntry,
  GHUser,
} from "./types";
import { utf8ToBase64 } from "./utils";

const API = "https://api.github.com";

export class GhError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GhError";
    this.status = status;
  }
}

export function isRateLimit(e: unknown) {
  return e instanceof GhError && e.status === 403 && /rate limit/i.test(e.message);
}

export function isAuthError(e: unknown) {
  return e instanceof GhError && e.status === 401;
}

interface ReqOpts {
  method?: string;
  body?: unknown;
  accept?: string;
  token?: string | null;
}

async function parseError(res: Response): Promise<GhError> {
  let message = `${res.status} ${res.statusText}`;
  try {
    const data = (await res.json()) as { message?: string; errors?: unknown[] };
    if (data?.message) message = data.message;
    if (Array.isArray(data?.errors) && data.errors.length) {
      const extra = data.errors
        .map((e) => {
          if (typeof e === "string") return e;
          const obj = e as Record<string, unknown>;
          return String(obj.message ?? obj.code ?? obj.field ?? JSON.stringify(obj));
        })
        .join("; ");
      message += ` — ${extra}`;
    }
  } catch {
    /* not JSON */
  }
  if (res.headers.get("x-ratelimit-remaining") === "0") message += " (API rate limit exceeded)";
  return new GhError(message, res.status);
}

export async function req<T>(path: string, opts: ReqOpts = {}): Promise<T> {
  const tk = opts.token !== undefined ? opts.token : useApp.getState().token;
  const url = path.startsWith("http") ? path : `${API}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? "GET",
      headers: {
        Accept: opts.accept ?? "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(tk ? { Authorization: `Bearer ${tk}` } : {}),
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      redirect: "follow",
    });
  } catch {
    throw new GhError("Network error — GitHub could not be reached", 0);
  }

  const remaining = res.headers.get("x-ratelimit-remaining");
  if (remaining !== null) {
    useApp.getState().setRate({
      remaining: Number(remaining),
      limit: Number(res.headers.get("x-ratelimit-limit") ?? 60),
      reset: Number(res.headers.get("x-ratelimit-reset") ?? 0),
    });
  }

  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

const enc = encodeURIComponent;

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      out[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return out;
}

/* ---------------------------------- users --------------------------------- */

export const getUser = (tk?: string) => req<GHUser>("/user", { token: tk });
export const getUserByName = (login: string) => req<GHUser>(`/users/${enc(login)}`);
export const updateUser = (patch: Record<string, unknown>) => req<GHUser>("/user", { method: "PATCH", body: patch });
export const listOrgs = () => req<GHOrg[]>("/user/orgs?per_page=100");

/* ---------------------------------- repos --------------------------------- */

export async function listUserRepos(): Promise<GHRepo[]> {
  const all: GHRepo[] = [];
  for (let page = 1; page <= 4; page++) {
    const batch = await req<GHRepo[]>(
      `/user/repos${qs({
        per_page: 100,
        page,
        sort: "updated",
        affiliation: "owner,collaborator,organization_member",
      })}`,
    );
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

export async function listReposFor(login: string): Promise<GHRepo[]> {
  const pages = await Promise.all(
    [1, 2, 3].map((page) => req<GHRepo[]>(`/users/${enc(login)}/repos${qs({ per_page: 100, page, sort: "updated" })}`)),
  );
  return pages.flat();
}

export const getRepo = (owner: string, repo: string) => req<GHRepo>(`/repos/${enc(owner)}/${enc(repo)}`);
export const patchRepo = (owner: string, repo: string, patch: Record<string, unknown>) =>
  req<GHRepo>(`/repos/${enc(owner)}/${enc(repo)}`, { method: "PATCH", body: patch });
export const deleteRepo = (owner: string, repo: string) =>
  req<void>(`/repos/${enc(owner)}/${enc(repo)}`, { method: "DELETE" });

export interface CreateRepoInput {
  name: string;
  description?: string;
  private?: boolean;
  homepage?: string;
  auto_init?: boolean;
  gitignore_template?: string;
  license_template?: string;
  has_issues?: boolean;
  has_wiki?: boolean;
  has_projects?: boolean;
  has_downloads?: boolean;
  default_branch?: string;
  is_template?: boolean;
}

export const createRepo = (owner: string | null, userLogin: string, input: CreateRepoInput) =>
  owner && owner !== userLogin
    ? req<GHRepo>(`/orgs/${enc(owner)}/repos`, { method: "POST", body: input })
    : req<GHRepo>("/user/repos", { method: "POST", body: input });

export const listStarred = () => req<GHRepo[]>("/user/starred?per_page=100&sort=updated");
export async function isStarred(owner: string, repo: string): Promise<boolean> {
  try {
    await req<void>(`/user/starred/${enc(owner)}/${enc(repo)}`);
    return true;
  } catch (e) {
    if (e instanceof GhError && e.status === 404) return false;
    throw e;
  }
}
export const starRepo = (owner: string, repo: string) =>
  req<void>(`/user/starred/${enc(owner)}/${enc(repo)}`, { method: "PUT" });
export const unstarRepo = (owner: string, repo: string) =>
  req<void>(`/user/starred/${enc(owner)}/${enc(repo)}`, { method: "DELETE" });
export const forkRepo = (owner: string, repo: string) =>
  req<GHRepo>(`/repos/${enc(owner)}/${enc(repo)}/forks`, { method: "POST" });

/* ----------------------------------- git ---------------------------------- */

export interface FullTree {
  entries: GHTreeEntry[];
  truncated: boolean;
  sha: string;
}

export async function getFullTree(owner: string, repo: string, ref: string): Promise<FullTree> {
  const base = `/repos/${enc(owner)}/${enc(repo)}/git/trees`;
  const first = await req<GHTree>(`${base}/${enc(ref)}?recursive=1`);
  if (!first.truncated) return { entries: first.tree, truncated: false, sha: first.sha };

  // Huge repository: walk the tree breadth-first without recursion.
  const root = await req<GHTree>(`${base}/${enc(ref)}`);
  const entries: GHTreeEntry[] = [...root.tree];
  const dirs = root.tree.filter((e) => e.type === "tree").map((e) => ({ path: e.path, sha: e.sha }));
  let dirsWalked = 0;
  while (dirs.length && entries.length < 25000 && dirsWalked < 700) {
    const dir = dirs.shift()!;
    dirsWalked++;
    try {
      const sub = await req<GHTree>(`${base}/${enc(dir.sha)}`);
      for (const e of sub.tree) {
        const full = `${dir.path}/${e.path}`;
        entries.push({ ...e, path: full });
        if (e.type === "tree") dirs.push({ path: full, sha: e.sha });
      }
    } catch {
      /* skip unreadable subtree */
    }
  }
  return { entries, truncated: dirs.length > 0, sha: root.sha };
}

export async function getBlobBase64(owner: string, repo: string, sha: string): Promise<{ base64: string; size: number }> {
  const blob = await req<GHBlob>(`/repos/${enc(owner)}/${enc(repo)}/git/blobs/${enc(sha)}`);
  const raw = blob.encoding === "base64" ? blob.content.replace(/\s/g, "") : utf8ToBase64(blob.content);
  return { base64: raw, size: blob.size };
}

export async function getContents(owner: string, repo: string, path: string, ref?: string) {
  return req<GHFileContent | GHFileContent[]>(
    `/repos/${enc(owner)}/${enc(repo)}/contents/${path.split("/").map(enc).join("/")}${qs({ ref })}`,
  );
}

export async function getReadme(owner: string, repo: string, ref?: string): Promise<{ path: string; sha: string; base64: string; size: number } | null> {
  try {
    const data = await req<GHFileContent>(`/repos/${enc(owner)}/${enc(repo)}/readme${qs({ ref })}`);
    if (!data?.sha) return null;
    if (data.content) {
      return { path: data.path, sha: data.sha, base64: data.content.replace(/\s/g, ""), size: data.size };
    }
    const blob = await getBlobBase64(owner, repo, data.sha);
    return { path: data.path, sha: data.sha, base64: blob.base64, size: blob.size };
  } catch (e) {
    if (e instanceof GhError && e.status === 404) return null;
    throw e;
  }
}

export const listBranches = (owner: string, repo: string) =>
  req<GHBranch[]>(`/repos/${enc(owner)}/${enc(repo)}/branches?per_page=100`);

export const getBranch = (owner: string, repo: string, branch: string) =>
  req<GHBranch>(`/repos/${enc(owner)}/${enc(repo)}/branches/${enc(branch)}`);

export const createBranch = async (owner: string, repo: string, branch: string, fromSha: string) => {
  await req(`/repos/${enc(owner)}/${enc(repo)}/git/refs`, {
    method: "POST",
    body: { ref: `refs/heads/${branch}`, sha: fromSha },
  });
  return branch;
};

export const deleteBranch = (owner: string, repo: string, branch: string) =>
  req<void>(`/repos/${enc(owner)}/${enc(repo)}/git/refs/heads/${enc(branch)}`, { method: "DELETE" });

export const listCommits = (owner: string, repo: string, opts: { sha?: string; path?: string; perPage?: number } = {}) =>
  req<GHCommit[]>(
    `/repos/${enc(owner)}/${enc(repo)}/commits${qs({ sha: opts.sha, path: opts.path, per_page: opts.perPage ?? 30 })}`,
  );

export interface CommitUpsert {
  path: string;
  base64?: string;
  /** Reuse an existing blob (zero-copy renames/moves). */
  sha?: string;
  executable?: boolean;
}

export interface CommitResult {
  sha: string;
  filesChanged: number;
}

/**
 * Commits many file writes/deletes in ONE commit using the Git Data API.
 * Works for empty repositories, folders, renames (delete + add) and files up to 100 MB.
 */
export async function commitChanges(
  owner: string,
  repo: string,
  opts: { branch: string; message: string; upserts?: CommitUpsert[]; deletes?: string[] },
): Promise<CommitResult> {
  const base = `/repos/${enc(owner)}/${enc(repo)}`;
  const upserts = opts.upserts ?? [];
  const deletes = opts.deletes ?? [];

  let parentSha: string | null = null;
  let baseTree: string | undefined;

  try {
    const ref = await req<{ object: { sha: string } }>(`${base}/git/ref/heads/${enc(opts.branch)}`);
    parentSha = ref.object.sha;
    const commit = await req<GHCommit & { tree?: { sha: string } }>(`${base}/git/commits/${parentSha}`);
    baseTree = commit.commit.tree?.sha ?? commit.tree?.sha;
  } catch (e) {
    if (!(e instanceof GhError) || (e.status !== 404 && e.status !== 409)) throw e;
    // Either the branch is missing or the repository is still empty.
    const info = await req<GHRepo>(base);
    let repoHasCommits = false;
    try {
      const ref = await req<{ object: { sha: string } }>(`${base}/git/ref/heads/${enc(info.default_branch)}`);
      parentSha = ref.object.sha;
      const commit = await req<GHCommit & { tree?: { sha: string } }>(`${base}/git/commits/${parentSha}`);
      baseTree = commit.commit.tree?.sha ?? commit.tree?.sha;
      repoHasCommits = true;
    } catch {
      repoHasCommits = false;
    }
    if (repoHasCommits && opts.branch !== info.default_branch) {
      throw new GhError(`Branch “${opts.branch}” was not found`, 404);
    }
  }

  const treeEntries: { path: string; mode: string; type: "blob"; sha: string | null }[] = [];

  await mapLimit(upserts, 6, async (file) => {
    let sha = file.sha;
    let executable = file.executable || file.path.endsWith(".sh");
    if (!sha) {
      const base64 = file.base64 ?? "";
      const blob = await req<{ sha: string }>(`${base}/git/blobs`, {
        method: "POST",
        body: { content: base64, encoding: "base64" },
      });
      sha = blob.sha;
      executable = executable || base64.startsWith("IyEv");
    }
    treeEntries.push({ path: file.path, mode: executable ? "100755" : "100644", type: "blob", sha });
  });

  for (const path of deletes) {
    treeEntries.push({ path, mode: "100644", type: "blob", sha: null });
  }

  if (!treeEntries.length) throw new GhError("Nothing to commit", 400);

  const tree = await req<{ sha: string }>(`${base}/git/trees`, {
    method: "POST",
    body: { ...(baseTree ? { base_tree: baseTree } : {}), tree: treeEntries },
  });

  const commit = await req<{ sha: string }>(`${base}/git/commits`, {
    method: "POST",
    body: { message: opts.message, tree: tree.sha, parents: parentSha ? [parentSha] : [] },
  });

  if (parentSha) {
    await req(`${base}/git/refs/heads/${enc(opts.branch)}`, {
      method: "PATCH",
      body: { sha: commit.sha, force: false },
    });
  } else {
    await req(`${base}/git/refs`, {
      method: "POST",
      body: { ref: `refs/heads/${opts.branch}`, sha: commit.sha },
    });
  }

  return { sha: commit.sha, filesChanged: treeEntries.length };
}

/* --------------------------------- issues --------------------------------- */

export const listIssues = (owner: string, repo: string, state: "open" | "closed" | "all" = "open") =>
  req<GHIssue[]>(`/repos/${enc(owner)}/${enc(repo)}/issues${qs({ state, per_page: 50, sort: "updated" })}`);
export const getIssue = (owner: string, repo: string, number: number) =>
  req<GHIssue>(`/repos/${enc(owner)}/${enc(repo)}/issues/${number}`);
export const listIssueComments = (owner: string, repo: string, number: number) =>
  req<GHComment[]>(`/repos/${enc(owner)}/${enc(repo)}/issues/${number}/comments?per_page=100`);
export const createIssue = (owner: string, repo: string, input: { title: string; body?: string; labels?: string[] }) =>
  req<GHIssue>(`/repos/${enc(owner)}/${enc(repo)}/issues`, { method: "POST", body: input });
export const patchIssue = (owner: string, repo: string, number: number, patch: Record<string, unknown>) =>
  req<GHIssue>(`/repos/${enc(owner)}/${enc(repo)}/issues/${number}`, { method: "PATCH", body: patch });
export const addIssueComment = (owner: string, repo: string, number: number, body: string) =>
  req<GHComment>(`/repos/${enc(owner)}/${enc(repo)}/issues/${number}/comments`, { method: "POST", body: { body } });
export const listLabels = (owner: string, repo: string) =>
  req<GHLabel[]>(`/repos/${enc(owner)}/${enc(repo)}/labels?per_page=100`);

/* ----------------------------- notifications ------------------------------ */

export const listNotifications = (all = false) =>
  req<GHNotification[]>(`/notifications${qs({ all: all ? "true" : undefined, per_page: 50 })}`);
export const markThreadRead = (id: string) =>
  req<void>(`/notifications/threads/${enc(id)}`, { method: "PATCH" });
export const markAllNotificationsRead = (lastReadAt?: string) =>
  req<void>(`/notifications`, { method: "PUT", body: { last_read_at: lastReadAt ?? new Date().toISOString() } });

/* --------------------------------- search --------------------------------- */

export const searchRepos = (query: string, sort = "stars") =>
  req<GHSearchResult<GHRepo>>(`/search/repositories${qs({ q: query, sort, per_page: 30 })}`);
export const searchUsers = (query: string) =>
  req<GHSearchResult<GHUser>>(`/search/users${qs({ q: query, per_page: 30 })}`);
export const searchCode = (query: string) =>
  req<GHSearchResult<{ name: string; path: string; sha: string; html_url: string; repository: GHRepo }>>(
    `/search/code${qs({ q: query, per_page: 30 })}`,
  );

/* ---------------------------------- extra --------------------------------- */

export const getLanguages = (owner: string, repo: string) =>
  req<Record<string, number>>(`/repos/${enc(owner)}/${enc(repo)}/languages`);
export const listReleases = (owner: string, repo: string) =>
  req<GHRelease[]>(`/repos/${enc(owner)}/${enc(repo)}/releases?per_page=10`);
export const getUserEvents = (login: string) =>
  req<GHEvent[]>(`/users/${enc(login)}/events${qs({ per_page: 40 })}`);
export const getRateLimit = () =>
  req<{ resources: { core: { limit: number; remaining: number; reset: number } } }>("/rate_limit");
