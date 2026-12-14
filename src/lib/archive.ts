import { gunzipSync, strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { looksBinary } from "./utils";

export type ArchiveEntry = { path: string; data: Uint8Array };

function cleanEntryPath(raw: string): string {
  return raw
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .replace(/\/{2,}/g, "/")
    .split("/")
    .filter((part) => part.length > 0 && part !== "." && part !== "..")
    .join("/");
}

function shouldSkip(path: string): boolean {
  const parts = path.split("/");
  if (parts[0] === "__MACOSX") return true;
  const last = parts[parts.length - 1];
  return last === ".DS_Store" || last === "Thumbs.db" || last === "desktop.ini";
}

export function isZipBytes(data: Uint8Array): boolean {
  return data.length > 4 && data[0] === 0x50 && data[1] === 0x4b && (data[2] === 0x03 || data[2] === 0x05 || data[2] === 0x07);
}

export function isGzipBytes(data: Uint8Array): boolean {
  return data.length > 2 && data[0] === 0x1f && data[1] === 0x8b;
}

/** Minimal POSIX/ustar tar reader — enough for real-world archives. */
export function parseTar(data: Uint8Array): ArchiveEntry[] {
  const out: ArchiveEntry[] = [];
  let offset = 0;
  const decoder = new TextDecoder("utf-8");
  const readString = (start: number, length: number) => {
    let end = start;
    while (end < start + length && data[end] !== 0) end += 1;
    return decoder.decode(data.subarray(start, end));
  };

  while (offset + 512 <= data.length) {
    const header = data.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;

    const name = readString(offset, 100);
    const sizeField = readString(offset + 124, 12).trim();
    const typeFlag = String.fromCharCode(data[offset + 156] || 0x30);
    const prefix = readString(offset + 345, 155);
    const size = parseInt(sizeField.replace(/[^0-7]/g, "") || "0", 8) || 0;
    const fullName = prefix ? `${prefix}/${name}` : name;
    const dataStart = offset + 512;

    if (typeFlag === "0" || typeFlag === "\u0000" || typeFlag === "7") {
      const path = cleanEntryPath(fullName);
      if (path && !shouldSkip(path) && size > 0) {
        out.push({ path, data: data.slice(dataStart, dataStart + size) });
      }
    }
    offset = dataStart + Math.ceil(size / 512) * 512;
  }
  return out;
}

/** Extracts .zip, .tar, .tar.gz and .tgz archives fully client-side. */
export function extractArchive(name: string, data: Uint8Array): ArchiveEntry[] {
  const lower = name.toLowerCase();
  const entries: ArchiveEntry[] = [];

  if (lower.endsWith(".zip") || isZipBytes(data)) {
    const files = unzipSync(data);
    for (const [rawPath, content] of Object.entries(files)) {
      if (rawPath.endsWith("/")) continue;
      const path = cleanEntryPath(rawPath);
      if (!path || shouldSkip(path)) continue;
      entries.push({ path, data: content });
    }
    return entries;
  }

  if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz") || isGzipBytes(data)) {
    const tarData = gunzipSync(data);
    return parseTar(tarData).filter((entry) => !shouldSkip(entry.path));
  }

  if (lower.endsWith(".tar")) {
    return parseTar(data).filter((entry) => !shouldSkip(entry.path));
  }

  throw new Error("unsupported-archive");
}

/** Builds a real .zip file from a list of entries. */
export function buildZip(entries: ArchiveEntry[]): Uint8Array {
  const tree: Record<string, Uint8Array> = {};
  for (const entry of entries) {
    if (!entry.path) continue;
    tree[entry.path] = entry.data;
  }
  return zipSync(tree, { level: 6 });
}

export function bytesToTextSafe(data: Uint8Array): { text: string; binary: boolean } {
  if (looksBinary(data)) return { text: "", binary: true };
  try {
    return { text: strFromU8(data), binary: false };
  } catch {
    return { text: "", binary: true };
  }
}

export function textToBytesSafe(text: string): Uint8Array {
  return strToU8(text);
}
