"use client";

import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { bytesToBase64, base64ToBytes, normalizePath, uid, basename, dirname } from "./utils";

/** A file stored in the local workspace. `content` is utf8 text for text files, base64 for binary. */
export interface WSFile {
  path: string;
  content: string;
  encoding: "utf8" | "base64";
  size: number;
  updatedAt: number;
}

export interface WSProject {
  id: string;
  name: string;
  files: Record<string, WSFile>;
  updatedAt: number;
}

const KEY = (id: string) => `gitshit:ws:${id}`;
const INDEX_KEY = "gitshit:ws:index";

export async function loadProject(id: string): Promise<WSProject | null> {
  const data = await idbGet<WSProject>(KEY(id));
  return data ?? null;
}

export async function saveProject(project: WSProject): Promise<void> {
  await idbSet(KEY(project.id), { ...project, updatedAt: Date.now() });
  const index = (await idbGet<string[]>(INDEX_KEY)) ?? [];
  if (!index.includes(project.id)) await idbSet(INDEX_KEY, [...index, project.id]);
}

export async function deleteProject(id: string): Promise<void> {
  await idbDel(KEY(id));
  const index = (await idbGet<string[]>(INDEX_KEY)) ?? [];
  await idbSet(INDEX_KEY, index.filter((x) => x !== id));
}

export async function listProjects(): Promise<string[]> {
  return (await idbGet<string[]>(INDEX_KEY)) ?? [];
}

export function newProject(name = "my-project"): WSProject {
  return { id: uid("ws_"), name, files: {}, updatedAt: Date.now() };
}

const TEXT_EXTENSIONS = new Set([
  "js", "mjs", "cjs", "jsx", "ts", "tsx", "json", "json5", "jsonc", "css", "scss", "sass", "less", "html", "htm", "xml", "svg",
  "md", "mdx", "markdown", "txt", "log", "csv", "tsv", "yml", "yaml", "toml", "ini", "cfg", "conf", "env", "sh", "bash", "zsh",
  "bat", "cmd", "ps1", "py", "pyi", "rb", "go", "rs", "java", "kt", "kts", "swift", "dart", "php", "c", "h", "cpp", "cc", "hpp",
  "cs", "sql", "graphql", "gql", "proto", "vue", "svelte", "astro", "lua", "r", "pl", "ex", "exs", "hs", "clj", "scala", "tf",
  "tex", "diff", "patch", "gitignore", "gitattributes", "editorconfig", "lock", "dockerfile", "gradle", "makefile", "cmake", "nix",
  "gitmodules", "npmrc", "nvmrc", "babelrc", "eslintrc", "prettierrc", "browserslistrc", "license", "readme", "vue", "rmd", "sol",
]);

export function isBinaryPath(path: string): boolean {
  const name = basename(path).toLowerCase();
  const ext = name.includes(".") ? name.split(".").pop()! : name;
  if (name.startsWith("dockerfile") || name === "makefile" || name.startsWith("readme") || name === "license") return false;
  if (name.startsWith(".env")) return false;
  if (TEXT_EXTENSIONS.has(ext)) return false;
  return true;
}

export async function fileToWSFile(file: File, path?: string): Promise<WSFile> {
  const finalPath = normalizePath(path ?? file.name);
  const buffer = new Uint8Array(await file.arrayBuffer());
  const binary = isBinaryPath(finalPath);
  return {
    path: finalPath,
    content: binary ? bytesToBase64(buffer) : new TextDecoder().decode(buffer),
    encoding: binary ? "base64" : "utf8",
    size: buffer.byteLength,
    updatedAt: Date.now(),
  };
}

export function wsFileToBytes(file: { content: string; encoding: "utf8" | "base64" }): Uint8Array {
  return file.encoding === "base64" ? base64ToBytes(file.content) : strToU8(file.content);
}

export function wsFileToBase64(file: { content: string; encoding: "utf8" | "base64" }): string {
  return file.encoding === "base64" ? file.content : bytesToBase64(strToU8(file.content));
}

/** Reads a FileList produced by <input webkitdirectory> preserving the folder structure. */
export async function filesFromInput(fileList: FileList | File[], stripRoot = true): Promise<WSFile[]> {
  const files = Array.from(fileList);
  const out: WSFile[] = [];
  for (const file of files) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const segments = rel.split("/").filter(Boolean);
    if (stripRoot && segments.length > 1) segments.shift();
    const path = normalizePath(segments.join("/"));
    if (!path) continue;
    out.push(await fileToWSFile(file, path));
  }
  return out;
}

/** Reads files AND folders from a drag & drop event, preserving the folder structure. */
export async function readDroppedFiles(dataTransfer: DataTransfer): Promise<WSFile[]> {
  const items = Array.from(dataTransfer.items ?? []);
  const roots = items
    .map((item) => (typeof item.webkitGetAsEntry === "function" ? item.webkitGetAsEntry() : null))
    .filter((entry): entry is FileSystemEntry => Boolean(entry));

  if (!roots.length) return filesFromInput(dataTransfer.files ?? [], false);

  const out: WSFile[] = [];
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => {
        (entry as FileSystemFileEntry).file(resolve, reject);
      });
      out.push(await fileToWSFile(file, prefix ? `${prefix}/${file.name}` : file.name));
      return;
    }
    if (entry.isDirectory) {
      const dirPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
        if (!batch.length) break;
        for (const child of batch) await walk(child, dirPath);
      }
    }
  };

  for (const root of roots) await walk(root, "");

  const topFolders = new Set(out.map((file) => file.path.split("/")[0]));
  const strip = topFolders.size === 1 && out.every((file) => file.path.includes("/"));
  return strip ? out.map((file) => ({ ...file, path: file.path.split("/").slice(1).join("/") })) : out;
}

export interface UnzipResult {
  files: WSFile[];
  skipped: string[];
  rootFolder: string | null;
}

export function unzipToFiles(data: Uint8Array, basePath = "", stripSingleRoot = true): UnzipResult {
  const entries = unzipSync(data);
  const names = Object.keys(entries).filter((n) => !n.endsWith("/") && !n.startsWith("__MACOSX/") && !n.endsWith(".DS_Store"));
  // Detect a single wrapping folder (e.g. "project-main/…") and strip it.
  let rootFolder: string | null = null;
  if (stripSingleRoot && names.length) {
    const firstSegments = new Set(names.map((n) => n.split("/")[0]));
    if (firstSegments.size === 1 && names.every((n) => n.includes("/"))) {
      rootFolder = [...firstSegments][0];
    }
  }
  const files: WSFile[] = [];
  const skipped: string[] = [];
  for (const name of names) {
    let path = normalizePath(name);
    if (rootFolder) path = path.slice(rootFolder.length + 1);
    if (!path) continue;
    if (basePath) path = normalizePath(`${basePath}/${path}`);
    const bytes = entries[name];
    const binary = isBinaryPath(path);
    if (bytes.byteLength > 100 * 1024 * 1024) {
      skipped.push(path);
      continue;
    }
    files.push({
      path,
      content: binary ? bytesToBase64(bytes) : strFromU8(bytes),
      encoding: binary ? "base64" : "utf8",
      size: bytes.byteLength,
      updatedAt: Date.now(),
    });
  }
  return { files, skipped, rootFolder };
}

export function projectToZip(files: Record<string, WSFile>): Uint8Array {
  const payload: Record<string, Uint8Array> = {};
  for (const file of Object.values(files)) {
    payload[file.path] = wsFileToBytes(file);
  }
  return zipSync(payload, { level: 6 });
}

export function downloadBytes(bytes: Uint8Array, filename: string, mime = "application/octet-stream") {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function movePathInRecord<T>(record: Record<string, T>, from: string, to: string): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === from) next[to] = value;
    else if (key.startsWith(`${from}/`)) next[`${to}${key.slice(from.length)}`] = value;
    else next[key] = value;
  }
  return next;
}

export function deletePathInRecord<T>(record: Record<string, T>, target: string): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === target || key.startsWith(`${target}/`)) continue;
    next[key] = value;
  }
  return next;
}

export function uniquePath(record: Record<string, unknown>, path: string): string {
  if (!record[path]) return path;
  const dir = dirname(path);
  const name = basename(path);
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 1; i < 1000; i++) {
    const candidate = normalizePath(`${dir ? `${dir}/` : ""}${stem}-${i}${ext}`);
    if (!record[candidate]) return candidate;
  }
  return `${path}-${Date.now()}`;
}
