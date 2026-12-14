import {
  base64ToBytes,
  bytesToBase64,
  bytesToText,
  extOf,
  textToBytes,
} from "./utils";

export const GITHUB_API = "https://api.github.com";

export class GhError extends Error {
  status: number;
  data: unknown;
  constructor(message: string, status = 0, data?: unknown) {
    super(message);
    this.name = "GhError";
    this.status = status;
    this.data = data;
  }
}

export type GhUser = {
  login: string;
  id: number;
  avatar_url: string;
  name: string | null;
  company: string | null;
  blog: string | null;
  location: string | null;
  email: string | null;
  bio: string | null;
  twitter_username?: string | null;
  public_repos: number;
  public_gists?: number;
  followers: number;
  following: number;
  created_at: string;
  html_url: string;
  type?: string;
  plan?: { name: string } | null;
};

export type GhRepo = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  owner: { login: string; avatar_url: string };
  description: string | null;
  fork: boolean;
  html_url: string;
  homepage: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  open_issues_count: number;
  default_branch: string;
  archived: boolean;
  disabled?: boolean;
  topics?: string[];
  pushed_at: string | null;
  updated_at: string;
  created_at: string;
  size?: number;
  permissions?: { admin?: boolean; maintain?: boolean; push?: boolean; triage?: boolean; pull?: boolean };
  has_issues?: boolean;
  has_wiki?: boolean;
  has_projects?: boolean;
  has_discussions?: boolean;
  visibility?: string;
};

export type GhEntry = {
  path: string;
  mode: string;
  type: "blob" | "tree" | "commit";
  sha: string;
  size?: number;
  url?: string;
};

export type GhTree = { sha: string; tree: GhEntry[]; truncated: boolean };

export type GhCommitListItem = {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: { name: string; email: string; date: string } | null;
    committer: { name: string; email: string; date: string } | null;
    comment_count?: number;
  };
  author: { login: string; avatar_url: string } | null;
};

export type GhBranch = {
  name: string;
  protected?: boolean;
  commit: { sha: string; url: string };
};

export type GhNotification = {
  id: string;
  unread: boolean;
  reason: string;
  updated_at: string;
  last_read_at: string | null;
  subject: {
    title: string;
    url: string | null;
    latest_comment_url?: string | null;
    type: string;
  };
  repository: { id: number; name: string; full_name: string; owner: { login: string; avatar_url: string }; private: boolean };
};

export type GhContentFile = {
  type: "file";
  name: string;
  path: string;
  sha: string;
  size: number;
  content?: string;
  encoding?: string;
  download_url: string | null;
  html_url?: string | null;
};

export type GhContentDir = {
  type: "dir";
  name: string;
  path: string;
  sha: string;
  size: number;
};

export type GhContent = GhContentFile | GhContentDir | { type: "symlink" | "submodule"; name: string; path: string; sha: string; size: number };

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function ghFetch<T>(token: string | null | undefined, path: string, init: RequestInit = {}): Promise<T> {
  const url = path.startsWith("http") ? path : `${GITHUB_API}${path}`;
  const headers = new Headers(init.headers ?? {});
  if (!headers.has("Accept")) headers.set("Accept", "application/vnd.github+json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  headers.set("X-GitHub-Api-Version", "2022-11-28");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, cache: "no-store" });
  } catch {
    throw new GhError("network", 0);
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  const data = parseJson(text);

  if (!response.ok) {
    const message =
      data && typeof data === "object" && "message" in (data as Record<string, unknown>)
        ? String((data as Record<string, unknown>).message)
        : `HTTP ${response.status}`;
    throw new GhError(message, response.status, data);
  }

  return (data ?? (text as unknown)) as T;
}

export async function ghFetchWithHeaders<T>(
  token: string | null | undefined,
  path: string,
): Promise<{ data: T; headers: Headers }> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${GITHUB_API}${path}`, { headers, cache: "no-store" });
  } catch {
    throw new GhError("network", 0);
  }
  const text = await response.text();
  const data = parseJson(text);
  if (!response.ok) throw new GhError(`HTTP ${response.status}`, response.status, data);
  return { data: (data ?? (text as unknown)) as T, headers: response.headers };
}

function seg(value: string): string {
  return encodeURIComponent(value);
}

function repoBase(owner: string, repo: string): string {
  return `/repos/${seg(owner)}/${seg(repo)}`;
}

function branchRefPath(branch: string): string {
  return branch.split("/").map(seg).join("/");
}

/* ------------------------------------------------------------------ */
/* user + auth                                                         */
/* ------------------------------------------------------------------ */

export function getUser(token: string): Promise<GhUser> {
  return ghFetch<GhUser>(token, "/user");
}

export function getRateLimit(token: string) {
  return ghFetch<{
    resources: {
      core: { limit: number; remaining: number; reset: number; used: number };
      search: { limit: number; remaining: number; reset: number };
    };
  }>(token, "/rate_limit");
}

/* ------------------------------------------------------------------ */
/* repositories                                                        */
/* ------------------------------------------------------------------ */

export async function listRepos(token: string, maxPages = 3): Promise<GhRepo[]> {
  const out: GhRepo[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const batch = await ghFetch<GhRepo[]>(
      token,
      `/user/repos?affiliation=owner,collaborator,organization_member&sort=updated&per_page=100&page=${page}`,
    );
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}

export function getRepo(token: string, owner: string, repo: string): Promise<GhRepo> {
  return ghFetch<GhRepo>(token, repoBase(owner, repo));
}

export type CreateRepoPayload = {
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
  has_discussions?: boolean;
};

export function createRepo(token: string, payload: CreateRepoPayload): Promise<GhRepo> {
  return ghFetch<GhRepo>(token, "/user/repos", { method: "POST", body: JSON.stringify(payload) });
}

export function updateRepo(
  token: string,
  owner: string,
  repo: string,
  patch: Record<string, unknown>,
): Promise<GhRepo> {
  return ghFetch<GhRepo>(token, repoBase(owner, repo), { method: "PATCH", body: JSON.stringify(patch) });
}

export async function deleteRepo(token: string, owner: string, repo: string): Promise<void> {
  await ghFetch<void>(token, repoBase(owner, repo), { method: "DELETE" });
}

export async function replaceTopics(token: string, owner: string, repo: string, topics: string[]): Promise<void> {
  await ghFetch<unknown>(token, `${repoBase(owner, repo)}/topics`, {
    method: "PUT",
    headers: { Accept: "application/vnd.github+json" },
    body: JSON.stringify({ names: topics }),
  });
}

export function listStarred(token: string, page = 1): Promise<GhRepo[]> {
  return ghFetch<GhRepo[]>(token, `/user/starred?per_page=60&page=${page}&sort=created`);
}

export async function isStarred(token: string, owner: string, repo: string): Promise<boolean> {
  try {
    await ghFetch<unknown>(token, `/user/starred/${seg(owner)}/${seg(repo)}`);
    return true;
  } catch {
    return false;
  }
}

export async function setStarred(token: string, owner: string, repo: string, starred: boolean): Promise<void> {
  await ghFetch<void>(token, `/user/starred/${seg(owner)}/${seg(repo)}`, {
    method: starred ? "PUT" : "DELETE",
    headers: { "Content-Length": "0" },
  });
}

export function getGitignoreTemplates(token: string): Promise<string[]> {
  return ghFetch<string[]>(token, "/gitignore/templates");
}

export type GhLicense = { key: string; name: string; spdx_id: string | null };
export function getLicenses(token: string): Promise<GhLicense[]> {
  return ghFetch<GhLicense[]>(token, "/licenses?per_page=100");
}

/* ------------------------------------------------------------------ */
/* git data                                                            */
/* ------------------------------------------------------------------ */

export function getRef(token: string, owner: string, repo: string, branch: string) {
  return ghFetch<{ ref: string; object: { sha: string; type: string }; sha?: string }>(
    token,
    `${repoBase(owner, repo)}/git/ref/heads/${branchRefPath(branch)}`,
  );
}

export async function getRefSha(token: string, owner: string, repo: string, branch: string): Promise<string | null> {
  try {
    const ref = await getRef(token, owner, repo, branch);
    return ref.object?.sha ?? ref.sha ?? null;
  } catch (error) {
    if (error instanceof GhError && (error.status === 404 || error.status === 409)) return null;
    throw error;
  }
}

export function getTree(token: string, owner: string, repo: string, ref: string): Promise<GhTree> {
  return ghFetch<GhTree>(token, `${repoBase(owner, repo)}/git/trees/${seg(ref)}?recursive=1`);
}

export function getCommit(token: string, owner: string, repo: string, sha: string) {
  return ghFetch<{ sha: string; tree: { sha: string }; parents: { sha: string }[]; message: string }>(
    token,
    `${repoBase(owner, repo)}/git/commits/${seg(sha)}`,
  );
}

export async function getBlobBytes(token: string, owner: string, repo: string, sha: string): Promise<Uint8Array> {
  const blob = await ghFetch<{ content: string; encoding: string; size: number }>(
    token,
    `${repoBase(owner, repo)}/git/blobs/${seg(sha)}`,
  );
  if (blob.encoding === "base64") return base64ToBytes(blob.content ?? "");
  return textToBytes(blob.content ?? "");
}

export async function getFileBytes(
  token: string,
  owner: string,
  repo: string,
  path: string,
  ref?: string,
): Promise<Uint8Array> {
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  const encodedPath = path.split("/").map(seg).join("/");
  const data = await ghFetch<GhContent | GhContent[]>(token, `${repoBase(owner, repo)}/contents/${encodedPath}${query}`);
  if (Array.isArray(data) || data.type !== "file") throw new GhError("Not a file", 422);
  if (data.content && data.encoding === "base64") return base64ToBytes(data.content);
  if (data.download_url) return downloadRaw(data.download_url, token);
  throw new GhError("File content unavailable", 422);
}

async function downloadRaw(url: string, token?: string | null): Promise<Uint8Array> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(url, { headers, cache: "no-store" });
  } catch {
    throw new GhError("network", 0);
  }
  if (!response.ok) throw new GhError(`HTTP ${response.status}`, response.status);
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

export function getContent(
  token: string,
  owner: string,
  repo: string,
  path: string,
  ref?: string,
): Promise<GhContent | GhContent[]> {
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  const encodedPath = path.split("/").map(seg).join("/");
  return ghFetch<GhContent | GhContent[]>(token, `${repoBase(owner, repo)}/contents/${encodedPath}${query}`);
}

export async function getReadme(
  token: string,
  owner: string,
  repo: string,
  ref?: string,
): Promise<{ text: string; path: string } | null> {
  try {
    const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
    const data = await ghFetch<GhContentFile>(token, `${repoBase(owner, repo)}/readme${query}`);
    if (data.content && data.encoding === "base64") {
      return { text: bytesToText(base64ToBytes(data.content)), path: data.path };
    }
    if (data.download_url) {
      const bytes = await downloadRaw(data.download_url, token);
      return { text: bytesToText(bytes), path: data.path };
    }
    return null;
  } catch {
    return null;
  }
}

export function listBranches(token: string, owner: string, repo: string): Promise<GhBranch[]> {
  return ghFetch<GhBranch[]>(token, `${repoBase(owner, repo)}/branches?per_page=100`);
}

export async function createBranch(
  token: string,
  owner: string,
  repo: string,
  name: string,
  fromBranch: string,
): Promise<void> {
  const sha = await getRefSha(token, owner, repo, fromBranch);
  if (!sha) throw new GhError("Source branch not found", 404);
  await ghFetch<unknown>(token, `${repoBase(owner, repo)}/git/refs`, {
    method: "POST",
    body: JSON.stringify({ ref: `refs/heads/${name}`, sha }),
  });
}

export async function deleteBranch(token: string, owner: string, repo: string, branch: string): Promise<void> {
  await ghFetch<void>(token, `${repoBase(owner, repo)}/git/refs/heads/${branchRefPath(branch)}`, {
    method: "DELETE",
  });
}

export async function listCommits(
  token: string,
  owner: string,
  repo: string,
  options: { sha?: string; path?: string; perPage?: number; page?: number } = {},
): Promise<GhCommitListItem[]> {
  const params = new URLSearchParams();
  params.set("per_page", String(options.perPage ?? 30));
  params.set("page", String(options.page ?? 1));
  if (options.sha) params.set("sha", options.sha);
  if (options.path) params.set("path", options.path);
  return ghFetch<GhCommitListItem[]>(token, `${repoBase(owner, repo)}/commits?${params.toString()}`);
}

export type CommitChange = {
  path: string;
  /** File bytes or text to write. Omit when deleting or reusing a blob. */
  content?: Uint8Array | string;
  /** Reuse an existing blob sha (fast rename/move without downloading content). */
  sha?: string;
  delete?: boolean;
  mode?: "100644" | "100755";
};

export type CommitResult = { commitSha: string; treeSha: string; branch: string };

/**
 * Creates one atomic commit for many file changes, using the Git Data API
 * (blob → tree → commit → ref). This is what makes folder uploads, renames,
 * moves and archive extraction land as a single commit.
 */
export async function commitChanges(
  token: string,
  args: {
    owner: string;
    repo: string;
    branch: string;
    message: string;
    changes: CommitChange[];
    defaultBranch?: string;
    onProgress?: (done: number, total: number, label: string) => void;
  },
): Promise<CommitResult> {
  const { owner, repo, branch, message, changes, onProgress } = args;
  if (changes.length === 0) throw new GhError("No changes", 400);

  const upserts = changes.filter((change) => !change.delete);
  const deletions = changes.filter((change) => change.delete);

  let parentSha = await getRefSha(token, owner, repo, branch);
  let existingBranch = parentSha !== null;

  if (!parentSha && args.defaultBranch && args.defaultBranch !== branch) {
    const defaultSha = await getRefSha(token, owner, repo, args.defaultBranch);
    if (defaultSha) {
      parentSha = defaultSha;
      existingBranch = false;
    }
  }

  let baseTreeSha: string | undefined;
  if (parentSha) {
    const parent = await getCommit(token, owner, repo, parentSha);
    baseTreeSha = parent.tree.sha;
  }

  const treeEntries: Array<Record<string, unknown>> = [];
  const total = upserts.length + 1;
  let done = 0;
  const queue = [...upserts];

  const workers = Array.from({ length: Math.min(4, Math.max(queue.length, 1)) }, async () => {
    for (;;) {
      const change = queue.shift();
      if (!change) return;
      if (change.sha) {
        treeEntries.push({ path: change.path, mode: change.mode ?? "100644", type: "blob", sha: change.sha });
      } else if (change.content !== undefined) {
        const base64 =
          typeof change.content === "string"
            ? bytesToBase64(textToBytes(change.content))
            : bytesToBase64(change.content);
        const blob = await ghFetch<{ sha: string }>(token, `${repoBase(owner, repo)}/git/blobs`, {
          method: "POST",
          body: JSON.stringify({ content: base64, encoding: "base64" }),
        });
        treeEntries.push({ path: change.path, mode: change.mode ?? "100644", type: "blob", sha: blob.sha });
      }
      done += 1;
      onProgress?.(done, total, change.path);
    }
  });
  await Promise.all(workers);

  for (const change of deletions) {
    treeEntries.push({ path: change.path, mode: change.mode ?? "100644", type: "blob", sha: null });
  }

  const tree = await ghFetch<{ sha: string }>(token, `${repoBase(owner, repo)}/git/trees`, {
    method: "POST",
    body: JSON.stringify(baseTreeSha ? { base_tree: baseTreeSha, tree: treeEntries } : { tree: treeEntries }),
  });
  onProgress?.(total, total, "tree");

  const commit = await ghFetch<{ sha: string }>(token, `${repoBase(owner, repo)}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message, tree: tree.sha, parents: parentSha ? [parentSha] : [] }),
  });

  if (existingBranch) {
    await ghFetch<unknown>(token, `${repoBase(owner, repo)}/git/refs/heads/${branchRefPath(branch)}`, {
      method: "PATCH",
      body: JSON.stringify({ sha: commit.sha, force: false }),
    });
  } else {
    await ghFetch<unknown>(token, `${repoBase(owner, repo)}/git/refs`, {
      method: "POST",
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }),
    });
  }

  return { commitSha: commit.sha, treeSha: tree.sha, branch };
}

/* ------------------------------------------------------------------ */
/* search                                                              */
/* ------------------------------------------------------------------ */

export type GhSearchResult<T> = { total_count: number; incomplete_results: boolean; items: T[] };

export function searchRepos(token: string, query: string, page = 1): Promise<GhSearchResult<GhRepo>> {
  const q = encodeURIComponent(query);
  return ghFetch<GhSearchResult<GhRepo>>(token, `/search/repositories?q=${q}&per_page=24&page=${page}`);
}

export function searchUsers(token: string, query: string, page = 1): Promise<GhSearchResult<GhUser>> {
  const q = encodeURIComponent(query);
  return ghFetch<GhSearchResult<GhUser>>(token, `/search/users?q=${q}&per_page=24&page=${page}`);
}

/* ------------------------------------------------------------------ */
/* notifications + activity                                            */
/* ------------------------------------------------------------------ */

export function listNotifications(
  token: string,
  options: { all?: boolean; participating?: boolean } = {},
): Promise<GhNotification[]> {
  const params = new URLSearchParams({ per_page: "50" });
  if (options.all) params.set("all", "true");
  if (options.participating) params.set("participating", "true");
  return ghFetch<GhNotification[]>(token, `/notifications?${params.toString()}`);
}

export async function markAllNotificationsRead(token: string): Promise<void> {
  await ghFetch<void>(token, "/notifications", {
    method: "PUT",
    body: JSON.stringify({ last_read_at: new Date().toISOString(), read: true }),
  });
}

export async function markNotificationRead(token: string, id: string): Promise<void> {
  await ghFetch<void>(token, `/notifications/threads/${seg(id)}`, { method: "PATCH" });
}

export type GhEvent = {
  id: string;
  type: string;
  created_at: string;
  actor: { login: string; avatar_url: string };
  repo: { id: number; name: string; url: string };
  payload: Record<string, unknown>;
};

export function getUserEvents(token: string, login: string, perPage = 12): Promise<GhEvent[]> {
  return ghFetch<GhEvent[]>(token, `/users/${seg(login)}/events/public?per_page=${perPage}`);
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

export function isEditableText(path: string): boolean {
  const ext = extOf(path);
  const blocked = new Set([
    "png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico", "svg", "pdf", "zip", "gz", "tgz", "tar", "rar", "7z",
    "mp3", "wav", "ogg", "flac", "m4a", "mp4", "mov", "webm", "mkv", "avi", "woff", "woff2", "ttf", "otf", "eot",
    "doc", "docx", "xls", "xlsx", "ppt", "pptx", "exe", "dll", "so", "dylib", "bin", "wasm", "class", "pyc", "jar",
    "apk", "ipa", "dmg", "iso", "epub",
  ]);
  return !blocked.has(ext);
}
