import { joinPath } from "./utils";

export type UploadFile = { path: string; data: Uint8Array; size: number };

function relativePathOf(file: File): string {
  const withRelative = file as File & { webkitRelativePath?: string };
  return withRelative.webkitRelativePath && withRelative.webkitRelativePath.length > 0
    ? withRelative.webkitRelativePath
    : file.name;
}

export async function readFile(file: File, prefix = ""): Promise<UploadFile> {
  const buffer = await file.arrayBuffer();
  return {
    path: joinPath(prefix, relativePathOf(file)),
    data: new Uint8Array(buffer),
    size: file.size,
  };
}

/** Reads files picked through <input type="file"> (including webkitdirectory). */
export async function filesFromInput(fileList: FileList | File[], prefix = ""): Promise<UploadFile[]> {
  const files = Array.from(fileList);
  const out: UploadFile[] = [];
  for (const file of files) {
    out.push(await readFile(file, prefix));
  }
  return out;
}

async function walkEntry(entry: FileSystemEntry, prefix: string, out: UploadFile[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => {
      (entry as FileSystemFileEntry).file(resolve, reject);
    });
    out.push(await readFile(file, prefix));
    return;
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const base = joinPath(prefix, entry.name);
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (batch.length === 0) break;
      for (const child of batch) {
        await walkEntry(child, base, out);
      }
    }
  }
}

/** Reads dropped files and folders recursively, preserving the folder structure. */
export async function filesFromDataTransfer(dataTransfer: DataTransfer, prefix = ""): Promise<UploadFile[]> {
  const out: UploadFile[] = [];
  const items = Array.from(dataTransfer.items ?? []);
  const entries: FileSystemEntry[] = [];
  for (const item of items) {
    if (typeof item.webkitGetAsEntry === "function") {
      const entry = item.webkitGetAsEntry();
      if (entry) entries.push(entry);
    }
  }
  if (entries.length > 0) {
    for (const entry of entries) {
      await walkEntry(entry, prefix, out);
    }
    return out;
  }
  if (dataTransfer.files && dataTransfer.files.length > 0) {
    return filesFromInput(dataTransfer.files, prefix);
  }
  return out;
}

/** Paths that exist on disk and are useful to skip when uploading a folder. */
export function shouldSkipUploadPath(path: string): boolean {
  const parts = path.split("/");
  if (parts.some((part) => part === ".git" || part === "node_modules" || part === "__MACOSX")) return true;
  const last = parts[parts.length - 1];
  return last === ".DS_Store" || last === "Thumbs.db";
}

export const GITHUB_MAX_FILE_BYTES = 100 * 1024 * 1024;
