"use client";

import { Eye, FilePlus, FolderPlus, RefreshCw, Upload, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { basename, cn, previewKind, splitLines, utf8ToBase64 } from "@/lib/utils";
import { CodeEditor } from "./CodeEditor";
import { FileIcon } from "./FileIcon";
import { FilePreview } from "./FilePreview";
import { FileTree, type TreeEntryLite } from "./FileTree";
import { Button, IconButton, Spinner } from "./ui";

export interface StagedFile {
  content: string;
  encoding: "utf8" | "base64";
}

export interface EditorWorkspaceProps {
  entries: TreeEntryLite[];
  loadFile: (path: string) => Promise<StagedFile>;
  staged: Record<string, StagedFile>;
  deleted: string[];
  onStage: (path: string, file: StagedFile) => void;
  onUnstage: (path: string) => void;
  onStageDelete: (path: string) => void;
  onUnstageDelete: (path: string) => void;
  onRenameRequest: (path: string) => void;
  onDeleteRequest: (path: string) => void;
  onNewFileRequest: (dir: string) => void;
  onNewFolderRequest: (dir: string) => void;
  onUploadRequest: () => void;
  onRefresh?: () => void;
  toolbar?: ReactNode;
  initialPath?: string | null;
  loading?: boolean;
  reloadKey?: number;
  emptyHint?: string;
  footerNote?: ReactNode;
  onActivePathChange?: (path: string | null) => void;
}

const BINARY_KINDS = new Set(["image", "svg", "pdf", "video", "audio", "binary"]);

export function EditorWorkspace({
  entries,
  loadFile,
  staged,
  deleted,
  onStage,
  onUnstage,
  onStageDelete,
  onUnstageDelete,
  onRenameRequest,
  onDeleteRequest,
  onNewFileRequest,
  onNewFolderRequest,
  onUploadRequest,
  onRefresh,
  toolbar,
  initialPath,
  loading,
  reloadKey = 0,
  emptyHint,
  footerNote,
  onActivePathChange,
}: EditorWorkspaceProps) {
  const { t } = useI18n();
  const [tabs, setTabs] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Record<string, StagedFile>>({});
  const [loadingPath, setLoadingPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<Record<string, "code" | "preview">>({});
  const [error, setError] = useState<string | null>(null);
  const requested = useRef<Set<string>>(new Set());
  const cacheRef = useRef(loaded);
  cacheRef.current = loaded;

  // Drop cached remote content when the parent asks for a refresh (e.g. after a commit).
  useEffect(() => {
    setLoaded({});
    requested.current = new Set();
    setError(null);
  }, [reloadKey]);

  const deletedSet = useMemo(() => new Set(deleted), [deleted]);

  const allEntries = useMemo<TreeEntryLite[]>(() => {
    const map = new Map<string, TreeEntryLite>();
    for (const entry of entries) map.set(entry.path, entry);
    for (const path of Object.keys(staged)) {
      if (!map.has(path) && !deletedSet.has(path)) map.set(path, { path, type: "blob" });
    }
    return [...map.values()];
  }, [entries, staged, deletedSet]);

  const knownPaths = useMemo(() => new Set(allEntries.filter((e) => e.type !== "tree").map((e) => e.path)), [allEntries]);

  const openFile = useCallback(
    async (path: string) => {
      setActive(path);
      setTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
      if (staged[path] || cacheRef.current[path] || requested.current.has(path)) return;
      requested.current.add(path);
      setLoadingPath(path);
      setError(null);
      try {
        const file = await loadFile(path);
        setLoaded((prev) => ({ ...prev, [path]: file }));
      } catch (e) {
        requested.current.delete(path);
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoadingPath((current) => (current === path ? null : current));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loadFile, staged],
  );

  useEffect(() => {
    if (initialPath) void openFile(initialPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  useEffect(() => {
    onActivePathChange?.(active);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // When files are renamed, moved or removed, keep the tab strip consistent.
  useEffect(() => {
    const valid = (p: string) => knownPaths.has(p) || !!staged[p] || deletedSet.has(p);
    setTabs((prev) => {
      const next = prev.filter(valid);
      return next.length === prev.length ? prev : next;
    });
    setActive((cur) => (cur && valid(cur) ? cur : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knownPaths, deletedSet]);

  useEffect(() => {
    if (active) return;
    const valid = (p: string) => knownPaths.has(p) || !!staged[p] || deletedSet.has(p);
    const last = [...tabs].reverse().find(valid);
    if (last) void openFile(last);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, tabs]);

  const closeTab = (path: string) => {
    setTabs((prev) => {
      const next = prev.filter((p) => p !== path);
      if (active === path) setActive(next[next.length - 1] ?? null);
      return next;
    });
  };

  const current = active ? (staged[active] ?? loaded[active] ?? null) : null;
  const kind = active ? previewKind(active) : "text";
  const isBinary = active ? BINARY_KINDS.has(kind) || current?.encoding === "base64" : false;
  const mode = active ? (viewMode[active] ?? (isBinary ? "preview" : "code")) : "code";
  const text = current && current.encoding === "utf8" ? current.content : "";
  const previewBase64 = useMemo(() => {
    if (!current) return "";
    return current.encoding === "base64" ? current.content : utf8ToBase64(current.content);
  }, [current]);

  const badges = useMemo(() => {
    const out: Record<string, "A" | "M" | "D"> = {};
    const entryPaths = new Set(entries.filter((e) => e.type !== "tree").map((e) => e.path));
    for (const path of Object.keys(staged)) out[path] = entryPaths.has(path) ? "M" : "A";
    for (const path of deleted) out[path] = "D";
    return out;
  }, [staged, deleted, entries]);

  const stagedCount = Object.keys(staged).length + deleted.length;

  const sidebar = (
    <aside className="card flex max-h-[46vh] min-h-[320px] flex-col p-2 lg:sticky lg:top-20 lg:max-h-[calc(100vh-190px)]">
      <div className="mb-2 flex items-center gap-1 px-1">
        <IconButton label={t("common.newFile")} onClick={() => onNewFileRequest("")} className="text-muted hover:text-accent">
          <FilePlus className="size-4" />
        </IconButton>
        <IconButton label={t("common.newFolder")} onClick={() => onNewFolderRequest("")} className="text-muted hover:text-accent">
          <FolderPlus className="size-4" />
        </IconButton>
        <IconButton label={t("common.upload")} onClick={onUploadRequest} className="text-muted hover:text-accent">
          <Upload className="size-4" />
        </IconButton>
        {onRefresh ? (
          <IconButton label={t("common.refresh")} onClick={onRefresh} className="text-muted hover:text-accent">
            <RefreshCw className="size-4" />
          </IconButton>
        ) : null}
      </div>
      <FileTree
        entries={allEntries}
        activePath={active}
        badges={badges}
        onSelect={(entry) => {
          if (entry.type === "tree" || deletedSet.has(entry.path)) return;
          void openFile(entry.path);
        }}
        onRename={onRenameRequest}
        onDelete={onDeleteRequest}
        onNewFile={onNewFileRequest}
        onNewFolder={onNewFolderRequest}
        loading={loading}
        emptyLabel={emptyHint}
        className="min-h-0 flex-1"
      />

      {stagedCount > 0 ? (
        <div className="mt-2 border-t border-line pt-2">
          <p className="px-1 pb-1 text-[11px] font-semibold text-muted">
            {t("common.changes")} · {stagedCount}
          </p>
          <div className="gs-scroll max-h-36 overflow-y-auto pe-1">
            {Object.keys(staged).map((path) => (
              <div key={path} className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] text-muted">
                <span
                  className={cn(
                    "rounded border px-1 text-[9px] font-bold",
                    badges[path] === "A" ? "border-ok/30 bg-ok/10 text-ok" : "border-warn/30 bg-warn/10 text-warn",
                  )}
                >
                  {badges[path]}
                </span>
                <span className="truncate" dir="ltr">
                  {path}
                </span>
                <button
                  title={t("common.discard")}
                  onClick={() => onUnstage(path)}
                  className="ms-auto rounded p-0.5 text-faint hover:text-danger"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
            {deleted.map((path) => (
              <div key={path} className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11px] text-muted">
                <span className="rounded border border-danger/30 bg-danger/10 px-1 text-[9px] font-bold text-danger">D</span>
                <span className="truncate line-through" dir="ltr">
                  {path}
                </span>
                <button
                  title={t("common.discard")}
                  onClick={() => onUnstageDelete(path)}
                  className="ms-auto rounded p-0.5 text-faint hover:text-ok"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </aside>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      {sidebar}
      <section className="card flex min-h-[520px] min-w-0 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
          <div className="hide-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {tabs.length === 0 ? (
              <span className="px-1 text-xs text-faint">{t("editor.noFile")}</span>
            ) : (
              tabs.map((path) => (
                <button
                  key={path}
                  onClick={() => setActive(path)}
                  className={cn(
                    "group flex h-8 shrink-0 items-center gap-2 rounded-lg px-2.5 text-xs transition-colors",
                    active === path ? "bg-elev text-fg" : "text-muted hover:bg-elev/60 hover:text-fg",
                  )}
                >
                  <FileIcon path={path} size={15} />
                  <span className="max-w-40 truncate" dir="ltr">
                    {basename(path)}
                  </span>
                  {staged[path] ? <span className="size-1.5 rounded-full bg-warn" /> : null}
                  <span
                    role="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(path);
                    }}
                    className="rounded p-0.5 text-faint opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                  >
                    <X className="size-3" />
                  </span>
                </button>
              ))
            )}
          </div>
          {toolbar}
        </div>

        {active ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-elev/30 px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-muted">
              <FileIcon path={active} size={14} />
              <span className="truncate" dir="ltr">
                {active}
              </span>
              {staged[active] ? (
                <span className="rounded border border-warn/30 bg-warn/10 px-1 text-[9px] font-bold text-warn">
                  {badges[active] ?? "M"}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {!isBinary ? (
                <Button
                  size="xs"
                  variant={mode === "code" ? "subtle" : "ghost"}
                  onClick={() => setViewMode((prev) => ({ ...prev, [active]: mode === "code" ? "preview" : "code" }))}
                >
                  <Eye className="size-3.5" />
                  {mode === "code" ? t("common.preview") : t("common.code")}
                </Button>
              ) : null}
              <span className="hidden items-center gap-2 text-[10px] text-faint sm:flex">
                <span>
                  {splitLines(text || "").length} {t("common.lines")}
                </span>
                <span>·</span>
                <span>UTF-8</span>
              </span>
            </div>
          </div>
        ) : null}

        <div className="relative min-h-0 flex-1">
          {error ? (
            <div className="m-4 rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs text-danger">{error}</div>
          ) : null}
          {!active ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-3 px-6 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                <FilePlus className="size-6" />
              </div>
              <p className="text-sm font-medium text-fg">{t("editor.welcome")}</p>
              <p className="max-w-sm text-xs leading-relaxed text-muted">{emptyHint ?? t("editor.projectSub")}</p>
            </div>
          ) : loadingPath === active && !current ? (
            <div className="flex h-full min-h-[360px] items-center justify-center gap-2 text-xs text-muted">
              <Spinner /> {t("common.loading")}
            </div>
          ) : !current ? (
            <div className="flex h-full min-h-[200px] items-center justify-center text-xs text-faint">
              {deletedSet.has(active) ? t("editor.stagedD") : t("common.loading")}
            </div>
          ) : mode === "preview" ? (
            <div className="gs-scroll h-full max-h-[68vh] overflow-auto p-3">
              <FilePreview path={active} base64={previewBase64} />
            </div>
          ) : (
            <div className="h-[62vh] min-h-[360px]">
              <CodeEditor
                value={text}
                path={active}
                onChange={(value) => onStage(active, { content: value, encoding: "utf8" })}
                minimap={false}
              />
            </div>
          )}
        </div>

        {footerNote ? <div className="border-t border-line bg-elev/30 px-3 py-2 text-[11px] text-faint">{footerNote}</div> : null}
      </section>
    </div>
  );
}

export default EditorWorkspace;
