"use client";

import { GhError, commitChanges, createBranch, getBranch, getRepo, getFullTree, type CommitResult, type CommitUpsert } from "./github";
import type { GHTreeEntry, GHRepo } from "./types";
import { dirname, normalizePath, utf8ToBase64 } from "./utils";

export function blobsUnder(entries: GHTreeEntry[], target: string): GHTreeEntry[] {
  return entries.filter((e) => e.type === "blob" && (e.path === target || e.path.startsWith(`${target}/`)));
}

/** Rename or move a file or a whole folder. Uses blob sha reuse so nothing is re-uploaded. */
export async function renameInRepo(
  owner: string,
  repo: string,
  branch: string,
  entries: GHTreeEntry[],
  from: string,
  to: string,
  message?: string,
): Promise<CommitResult> {
  const source = normalizePath(from);
  const dest = normalizePath(to);
  if (!dest) throw new Error("Destination path is required");
  if (source === dest) throw new Error("The new path is identical to the old one");
  if (dest.startsWith(`${source}/`)) throw new Error("A folder cannot be moved inside itself");

  const children = blobsUnder(entries, source);
  if (!children.length) throw new Error("Nothing to move at this path");

  const existing = new Set(entries.filter((e) => e.type !== "tree").map((e) => e.path));
  const upserts: CommitUpsert[] = [];
  for (const child of children) {
    const newPath = `${dest}${child.path.slice(source.length)}`;
    if (existing.has(newPath)) throw new Error(`A file already exists at ${newPath}`);
    upserts.push({ path: newPath, sha: child.sha });
  }
  const deletes = children.map((c) => c.path);

  return commitChanges(owner, repo, {
    branch,
    message: message ?? `Rename ${source} to ${dest}`,
    upserts,
    deletes,
  });
}

export async function deleteInRepo(
  owner: string,
  repo: string,
  branch: string,
  entries: GHTreeEntry[],
  target: string,
  message?: string,
): Promise<CommitResult> {
  const children = blobsUnder(entries, normalizePath(target));
  if (!children.length) throw new Error("Nothing to delete at this path");
  return commitChanges(owner, repo, {
    branch,
    message: message ?? `Delete ${target}`,
    deletes: children.map((c) => c.path),
  });
}

export async function createFileInRepo(
  owner: string,
  repo: string,
  branch: string,
  path: string,
  content: string,
  message?: string,
): Promise<CommitResult> {
  return commitChanges(owner, repo, {
    branch,
    message: message ?? `Create ${path}`,
    upserts: [{ path: normalizePath(path), base64: utf8ToBase64(content) }],
  });
}

/** Git cannot store empty folders — this creates the folder with a .gitkeep placeholder. */
export async function createFolderInRepo(
  owner: string,
  repo: string,
  branch: string,
  path: string,
): Promise<CommitResult> {
  const dir = normalizePath(path);
  if (!dir) throw new Error("Folder path is required");
  return commitChanges(owner, repo, {
    branch,
    message: `Create folder ${dir}`,
    upserts: [{ path: `${dir}/.gitkeep`, base64: "" }],
  });
}

export interface CommitTarget {
  owner: string;
  repo: string;
  branch: string;
  fromBranch?: string;
  createBranch?: boolean;
  message: string;
  upserts: CommitUpsert[];
  deletes?: string[];
}

/** Commits to a branch, optionally creating that branch from the default branch first. */
export async function commitToTarget(target: CommitTarget): Promise<CommitResult> {
  const { owner, repo, branch, message, upserts, deletes } = target;
  if (target.createBranch) {
    try {
      const source = target.fromBranch ?? (await getRepo(owner, repo)).default_branch;
      const ref = await getBranch(owner, repo, source).catch(() => null);
      if (!ref) {
        // Empty repository: no branch to fork from, commitChanges will create the first ref.
      } else {
        try {
          await createBranch(owner, repo, branch, ref.commit.sha);
        } catch (e) {
          if (!(e instanceof GhError && e.status === 422)) throw e;
        }
      }
    } catch {
      /* fall through — commitChanges reports a meaningful error */
    }
  }
  return commitChanges(owner, repo, { branch, message, upserts, deletes });
}

export async function fetchRepoFiles(
  owner: string,
  repo: string,
  ref: string,
  load: (sha: string) => Promise<{ base64: string; size: number }>,
  limit = 300,
): Promise<{ tree: GHTreeEntry[]; files: { path: string; base64: string }[] }> {
  const tree = await getFullTree(owner, repo, ref);
  const blobs = tree.entries.filter((e) => e.type === "blob").slice(0, limit);
  const files: { path: string; base64: string }[] = [];
  for (const entry of blobs) {
    const { base64 } = await load(entry.sha);
    files.push({ path: entry.path, base64 });
  }
  return { tree: tree.entries, files };
}

export async function loadRepoContext(owner: string, repo: string): Promise<{ info: GHRepo; tree: GHTreeEntry[] }> {
  const info = await getRepo(owner, repo);
  const tree = await getFullTree(owner, repo, info.default_branch);
  return { info, tree: tree.entries };
}

export function parentDir(path: string) {
  return dirname(normalizePath(path));
}

/** Commits a batch of text/binary files (used by uploads and pushes). */
export async function pushFiles(
  owner: string,
  repo: string,
  branch: string,
  files: { path: string; content: string; encoding: "utf8" | "base64" }[],
  message: string,
  deletes: string[] = [],
): Promise<CommitResult> {
  const upserts: CommitUpsert[] = files.map((file) => ({
    path: normalizePath(file.path),
    base64: file.encoding === "base64" ? file.content : utf8ToBase64(file.content),
  }));
  return commitChanges(owner, repo, { branch, message, upserts, deletes });
}
