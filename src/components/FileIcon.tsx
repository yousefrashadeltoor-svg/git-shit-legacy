"use client";

import { Icon, addCollection } from "@iconify/react";
import type { IconifyJSON } from "@iconify/types";
import { EXT_ICON, FILE_NAME_ICON, FOLDER_ICON, ICON_COLLECTION } from "@/lib/iconSet.generated";
import { basename, cn, extOf } from "@/lib/utils";

let registered = false;
function ensureRegistered() {
  if (registered) return;
  try {
    addCollection(ICON_COLLECTION as unknown as IconifyJSON);
    registered = true;
  } catch {
    /* ignore */
  }
}

const PREFIX = "vscode-icons";

export function iconNameFor(path: string, type: "blob" | "tree", open = false): string {
  if (type === "tree") {
    const byName = FOLDER_ICON[basename(path).toLowerCase()];
    if (byName) return byName;
    return open ? "default-folder-opened" : "default-folder";
  }
  const name = basename(path).toLowerCase();
  const typed = FILE_NAME_ICON[name];
  if (typed) return typed;
  const ext = extOf(path);
  if (ext && EXT_ICON[ext]) return EXT_ICON[ext];
  if (name.startsWith("dockerfile")) return "file-type-docker2";
  if (name.startsWith("readme")) return "file-type-readme";
  if (name.startsWith("license") || name.startsWith("licence")) return "file-type-license";
  if (name.startsWith(".env")) return "file-type-dotenv";
  return "default-file";
}

export function FileIcon({
  path,
  type = "blob",
  open = false,
  size = 16,
  className,
}: {
  path: string;
  type?: "blob" | "tree";
  open?: boolean;
  size?: number;
  className?: string;
}) {
  ensureRegistered();
  const name = iconNameFor(path, type, open);
  return <Icon icon={`${PREFIX}:${name}`} width={size} height={size} className={cn("shrink-0", className)} />;
}

export function FolderIcon({ path, open = false, size = 16 }: { path: string; open?: boolean; size?: number }) {
  return <FileIcon path={path} type="tree" open={open} size={size} />;
}
