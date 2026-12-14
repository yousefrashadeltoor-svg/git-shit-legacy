"use client";

import { ChevronRight, FilePlus, FolderPlus, Pencil, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { basename, cn, dirname } from "@/lib/utils";
import { FileIcon } from "./FileIcon";

export interface TreeEntryLite {
  path: string;
  type: "blob" | "tree" | "commit";
  size?: number;
}

interface Node {
  name: string;
  path: string;
  type: "blob" | "tree";
  size?: number;
  children: Node[];
}

function buildTree(entries: TreeEntryLite[]): Node {
  const dirs = new Map<string, Node>();
  const root: Node = { name: "", path: "", type: "tree", children: [] };

  const ensureDir = (path: string): Node => {
    if (!path) return root;
    const found = dirs.get(path);
    if (found) return found;
    const parent = ensureDir(dirname(path));
    const node: Node = { name: basename(path), path, type: "tree", children: [] };
    dirs.set(path, node);
    parent.children.push(node);
    return node;
  };

  for (const entry of entries) {
    if (entry.type === "tree") {
      ensureDir(entry.path);
    } else if (entry.type === "blob") {
      const parent = ensureDir(dirname(entry.path));
      if (!parent.children.some((c) => c.path === entry.path)) {
        parent.children.push({ name: basename(entry.path), path: entry.path, type: "blob", size: entry.size, children: [] });
      }
    }
  }

  const sortNode = (node: Node) => {
    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === "tree" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    node.children.forEach((child) => {
      if (child.type === "tree") sortNode(child);
    });
  };
  sortNode(root);
  return root;
}

const badgeStyles: Record<string, string> = {
  A: "text-ok bg-ok/10 border-ok/30",
  M: "text-warn bg-warn/10 border-warn/30",
  D: "text-danger bg-danger/10 border-danger/30",
};

export interface FileTreeProps {
  entries: TreeEntryLite[];
  activePath?: string | null;
  onSelect?: (entry: TreeEntryLite) => void;
  badges?: Record<string, "A" | "M" | "D">;
  onRename?: (path: string) => void;
  onDelete?: (path: string) => void;
  onNewFile?: (dir: string) => void;
  onNewFolder?: (dir: string) => void;
  header?: ReactNode;
  footer?: ReactNode;
  className?: string;
  emptyLabel?: string;
  loading?: boolean;
  showSearch?: boolean;
}

export function FileTree({
  entries,
  activePath,
  onSelect,
  badges = {},
  onRename,
  onDelete,
  onNewFile,
  onNewFolder,
  header,
  footer,
  className,
  emptyLabel,
  loading,
  showSearch = true,
}: FileTreeProps) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");

  const tree = useMemo(() => buildTree(entries), [entries]);

  // Auto-expand top-level folders and the path of the active file.
  useEffect(() => {
    setExpanded((prev) => {
      const next = new Set(prev);
      const topLevel = tree.children.filter((c) => c.type === "tree").map((c) => c.path);
      if (next.size === 0) topLevel.forEach((p) => next.add(p));
      if (activePath) {
        const parts = activePath.split("/");
        for (let i = 1; i < parts.length; i++) next.add(parts.slice(0, i).join("/"));
      }
      return next;
    });
  }, [tree, activePath]);

  const toggle = (path: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const q = query.trim().toLowerCase();
  const flatMatches = useMemo(() => {
    if (!q) return null;
    return entries
      .filter((e) => e.type !== "tree" && e.path.toLowerCase().includes(q))
      .sort((a, b) => a.path.localeCompare(b.path))
      .slice(0, 400);
  }, [entries, q]);

  const actions = (node: Node) => (
    <span className="ms-auto flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      {node.type === "tree" && onNewFile ? (
        <button
          title={t("common.newFile")}
          className="rounded p-1 text-faint hover:bg-surface hover:text-accent"
          onClick={(e) => {
            e.stopPropagation();
            onNewFile(node.path);
          }}
        >
          <FilePlus className="size-3.5" />
        </button>
      ) : null}
      {onRename ? (
        <button
          title={t("common.rename")}
          className="rounded p-1 text-faint hover:bg-surface hover:text-accent"
          onClick={(e) => {
            e.stopPropagation();
            onRename(node.path);
          }}
        >
          <Pencil className="size-3.5" />
        </button>
      ) : null}
      {onDelete ? (
        <button
          title={t("common.delete")}
          className="rounded p-1 text-faint hover:bg-surface hover:text-danger"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(node.path);
          }}
        >
          <Trash2 className="size-3.5" />
        </button>
      ) : null}
    </span>
  );

  const renderNode = (node: Node, depth: number): ReactNode => {
    const isDir = node.type === "tree";
    const open = expanded.has(node.path);
    const badge = badges[node.path];
    const active = activePath === node.path;
    return (
      <div key={node.path}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (isDir) toggle(node.path);
            onSelect?.({ path: node.path, type: node.type });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (isDir) toggle(node.path);
              onSelect?.({ path: node.path, type: node.type });
            }
          }}
          className={cn(
            "group flex cursor-pointer items-center gap-1.5 rounded-lg py-1 pe-1 text-[13px] transition-colors",
            active ? "bg-accent/12 text-fg" : "text-muted hover:bg-elev hover:text-fg",
          )}
          style={{ paddingInlineStart: 6 + depth * 12 }}
        >
          {isDir ? (
            <ChevronRight className={cn("size-3.5 shrink-0 text-faint transition-transform", open && "rotate-90")} />
          ) : (
            <span className="w-3.5 shrink-0" />
          )}
          <FileIcon path={node.path} type={isDir ? "tree" : "blob"} open={open} size={16} />
          <span className="truncate">{node.name}</span>
          {badge ? (
            <span className={cn("ms-1 rounded border px-1 text-[9px] font-bold leading-4", badgeStyles[badge])}>{badge}</span>
          ) : null}
          {actions(node)}
        </div>
        {isDir && open ? <div>{node.children.map((child) => renderNode(child, depth + 1))}</div> : null}
      </div>
    );
  };

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      {header}
      {showSearch ? (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute inset-y-0 start-2.5 my-auto size-3.5 text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("repos.filter")}
            className="h-8 w-full rounded-lg border border-line bg-surface ps-8 pe-2 text-xs text-fg placeholder:text-faint focus:border-accent focus:outline-none"
          />
        </div>
      ) : null}
      <div className="gs-scroll min-h-0 flex-1 overflow-y-auto pe-1">
        {loading ? (
          <div className="space-y-2 py-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-6 animate-pulse rounded-md bg-elev" style={{ marginInlineStart: (i % 3) * 12 }} />
            ))}
          </div>
        ) : flatMatches ? (
          flatMatches.length ? (
            flatMatches.map((entry) => (
              <div
                key={entry.path}
                onClick={() => onSelect?.(entry)}
                className={cn(
                  "group flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[13px]",
                  activePath === entry.path ? "bg-accent/12 text-fg" : "text-muted hover:bg-elev hover:text-fg",
                )}
              >
                <FileIcon path={entry.path} size={16} />
                <span className="truncate" dir="ltr">
                  {entry.path}
                </span>
                {badges[entry.path] ? (
                  <span className={cn("ms-auto rounded border px-1 text-[9px] font-bold", badgeStyles[badges[entry.path]])}>
                    {badges[entry.path]}
                  </span>
                ) : null}
              </div>
            ))
          ) : (
            <p className="px-2 py-6 text-center text-xs text-faint">{t("common.empty")}</p>
          )
        ) : tree.children.length ? (
          tree.children.map((child) => renderNode(child, 0))
        ) : (
          <p className="px-2 py-8 text-center text-xs leading-relaxed text-faint">{emptyLabel ?? t("common.empty")}</p>
        )}
      </div>
      {footer}
    </div>
  );
}

export default FileTree;
