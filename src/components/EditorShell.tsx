"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Download,
  FilePlus2,
  FolderPlus,
  PanelLeft,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";
import { isArchivePath, languageLabel } from "@/lib/filetypes";
import { FileIcon, FolderGlyph } from "@/lib/fileicons";
import { filesFromDataTransfer, filesFromInput, shouldSkipUploadPath, type UploadFile } from "@/lib/upload";
import {
  base64ToBytes,
  baseName,
  cn,
  dirName,
  errorMessage,
  formatBytes,
  isValidRepoPath,
  joinPath,
  normalizePath,
} from "@/lib/utils";
import { CodeEditor } from "./CodeEditor";
import { FilePreview } from "./FilePreview";
import { Button, EmptyState, Field, Input, Modal, Spinner } from "./ui";

export type EditorEntry = { path: string; size?: number; sha?: string };

export type LoadedFile = {
  content: string;
  binary?: boolean;
  size?: number;
  sha?: string;
  tooLarge?: boolean;
};

export type DirtyDoc = { path: string; content: string; binary: boolean; sha?: string };

export type OpenDoc = DirtyDoc & {
  original: string;
  size?: number;
  loading: boolean;
  tooLarge: boolean;
  error?: string | null;
};

type TreeNode = { name: string; path: string; isFolder: boolean; children: TreeNode[]; size?: number };

export type EditorShellProps = {
  title: string;
  subtitle?: string;
  sidebarHeader?: ReactNode;
  headerActions?: ReactNode;
  banner?: ReactNode;
  files: EditorEntry[];
  filesLoading?: boolean;
  onRefresh?: () => void;
  loadFile: (path: string) => Promise<LoadedFile>;
  onSave: (dirty: DirtyDoc[], all: OpenDoc[]) => Promise<void>;
  autoSave?: boolean;
  onCreateEntry?: (path: string, isFolder: boolean) => Promise<void> | void;
  onDeleteEntry?: (path: string, isFolder: boolean) => Promise<void> | void;
  onRenameEntry?: (from: string, to: string, isFolder: boolean) => Promise<void> | void;
  onUploadFiles?: (files: UploadFile[], targetFolder: string) => Promise<void> | void;
  onExtractArchive?: (path: string, targetFolder: string) => Promise<void> | void;
  onDownloadEntry?: (path: string) => Promise<void> | void;
  maxFileSize?: number;
  readOnly?: boolean;
  emptyHint?: string;
  saveLabel?: string;
  initialPath?: string;
  onClose?: () => void;
};

type DialogKind = "newFile" | "newFolder" | "rename" | "delete" | "upload" | "extract" | null;

export function EditorShell({
  title,
  subtitle,
  sidebarHeader,
  headerActions,
  banner,
  files,
  filesLoading = false,
  onRefresh,
  loadFile,
  onSave,
  autoSave = false,
  onCreateEntry,
  onDeleteEntry,
  onRenameEntry,
  onUploadFiles,
  onExtractArchive,
  onDownloadEntry,
  maxFileSize,
  readOnly = false,
  emptyHint,
  saveLabel,
  initialPath,
  onClose,
}: EditorShellProps) {
  const { t } = useI18n();
  const { prefs } = usePrefs();

  const [docs, setDocs] = useState<Record<string, OpenDoc>>({});
  const [tabOrder, setTabOrder] = useState<string[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [selectedFolder, setSelectedFolder] = useState("");
  const [filter, setFilter] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [targetPath, setTargetPath] = useState("");
  const [pathInput, setPathInput] = useState("");
  const [folderInput, setFolderInput] = useState("");
  const [uploads, setUploads] = useState<UploadFile[]>([]);
  const [dialogBusy, setDialogBusy] = useState(false);

  const docsRef = useRef(docs);
  docsRef.current = docs;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const loadFileRef = useRef(loadFile);
  loadFileRef.current = loadFile;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  /* --------------------------- explorer tree --------------------------- */

  const root = useMemo(() => {
    const rootNode: TreeNode = { name: "", path: "", isFolder: true, children: [] };
    const map = new Map<string, TreeNode>([["", rootNode]]);

    const ensureFolder = (path: string): TreeNode => {
      const existing = map.get(path);
      if (existing) return existing;
      const parent = ensureFolder(dirName(path));
      const node: TreeNode = { name: baseName(path), path, isFolder: true, children: [] };
      map.set(path, node);
      parent.children.push(node);
      return node;
    };

    for (const file of files) {
      const clean = normalizePath(file.path);
      if (!clean) continue;
      const parent = ensureFolder(dirName(clean));
      if (!map.has(clean)) {
        const node: TreeNode = { name: baseName(clean), path: clean, isFolder: false, children: [], size: file.size };
        map.set(clean, node);
        parent.children.push(node);
      }
    }

    const sortNode = (node: TreeNode) => {
      node.children.sort((a, b) => {
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
      });
      node.children.forEach(sortNode);
    };
    sortNode(rootNode);
    return rootNode;
  }, [files]);

  const rows = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const out: Array<TreeNode & { depth: number }> = [];
    if (query) {
      const walk = (node: TreeNode, depth: number) => {
        for (const child of node.children) {
          out.push({ ...child, depth });
          if (child.isFolder) walk(child, depth + 1);
        }
      };
      walk(root, 0);
      return out.filter((row) => row.path.toLowerCase().includes(query));
    }
    const walkVisible = (node: TreeNode, depth: number) => {
      for (const child of node.children) {
        out.push({ ...child, depth });
        if (child.isFolder && !collapsed.has(child.path)) walkVisible(child, depth + 1);
      }
    };
    walkVisible(root, 0);
    return out;
  }, [root, collapsed, filter]);

  useEffect(() => {
    if (selectedFolder && !files.some((file) => file.path.startsWith(`${selectedFolder}/`))) {
      setSelectedFolder("");
    }
  }, [files, selectedFolder]);

  /* ------------------------------ tabs -------------------------------- */

  const openFile = useCallback(async (path: string) => {
    setActivePath(path);
    setSidebarOpen(false);
    setTabOrder((previous) => (previous.includes(path) ? previous : [...previous, path]));
    const existing = docsRef.current[path];
    if (existing && !existing.loading && !existing.error && !existing.tooLarge) return;
    if (existing?.loading) return;
    setDocs((previous) => ({
      ...previous,
      [path]: {
        path,
        content: "",
        original: "",
        binary: false,
        loading: true,
        tooLarge: false,
        error: null,
      },
    }));
    try {
      const loaded = await loadFileRef.current(path);
      setDocs((previous) => {
        const before = previous[path];
        const keepEdits = before && before.content !== before.original && before.original.length > 0;
        return {
          ...previous,
          [path]: {
            path,
            content: keepEdits && before ? before.content : loaded.content,
            original: loaded.content,
            binary: loaded.binary ?? false,
            size: loaded.size,
            sha: loaded.sha,
            loading: false,
            tooLarge: loaded.tooLarge ?? false,
            error: null,
          },
        };
      });
    } catch (error) {
      setDocs((previous) => ({
        ...previous,
        [path]: {
          ...(previous[path] ?? {
            path,
            content: "",
            original: "",
            binary: false,
            tooLarge: false,
          }),
          loading: false,
          error: errorMessage(error),
        },
      }));
    }
  }, []);

  const initialOpenedRef = useRef(false);
  useEffect(() => {
    if (initialOpenedRef.current || !initialPath) return;
    if (!files.some((file) => file.path === initialPath)) return;
    initialOpenedRef.current = true;
    void openFile(initialPath);
  }, [files, initialPath, openFile]);

  const closeTab = useCallback(
    (path: string) => {
      const doc = docsRef.current[path];
      if (doc && doc.content !== doc.original) {
        if (!window.confirm(t("ed.discardWarn", { name: baseName(path) }))) return;
      }
      setDocs((previous) => {
        const next = { ...previous };
        delete next[path];
        return next;
      });
      setTabOrder((previous) => {
        const next = previous.filter((item) => item !== path);
        setActivePath((current) => {
          if (current !== path) return current;
          const index = previous.indexOf(path);
          return next[index] ?? next[index - 1] ?? null;
        });
        return next;
      });
    },
    [t],
  );

  const dirtyDocs = useMemo(
    () => Object.values(docs).filter((doc) => !doc.loading && !doc.error && doc.content !== doc.original),
    [docs],
  );
  const dirtyPaths = useMemo(() => new Set(dirtyDocs.map((doc) => doc.path)), [dirtyDocs]);
  const dirtySignature = dirtyDocs.map((doc) => `${doc.path}:${doc.content.length}`).join("|");

  const save = useCallback(async () => {
    const dirty = Object.values(docsRef.current).filter(
      (doc) => !doc.loading && !doc.error && doc.content !== doc.original,
    );
    if (dirty.length === 0) return;
    setSaving(true);
    try {
      await onSaveRef.current(
        dirty.map((doc) => ({ path: doc.path, content: doc.content, binary: doc.binary, sha: doc.sha })),
        Object.values(docsRef.current),
      );
      setDocs((previous) => {
        const next = { ...previous };
        for (const doc of dirty) {
          const current = next[doc.path];
          if (current) next[doc.path] = { ...current, original: current.content };
        }
        return next;
      });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }, []);

  useEffect(() => {
    if (!autoSave || !dirtySignature) return;
    const timer = window.setTimeout(() => {
      void save();
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [autoSave, dirtySignature, save]);

  /* --------------------------- entry actions -------------------------- */

  const ensurePath = (raw: string): string | null => {
    const clean = normalizePath(raw.trim());
    if (!clean) {
      toast.error(t("ed.pathRequired"));
      return null;
    }
    if (!isValidRepoPath(clean)) {
      toast.error(t("ed.invalidPath"));
      return null;
    }
    return clean;
  };

  const closeDialog = () => {
    if (dialogBusy) return;
    setDialog(null);
    setTargetPath("");
    setUploads([]);
    setDialogBusy(false);
  };

  const submitDialog = async () => {
    setDialogBusy(true);
    try {
      if (dialog === "newFile" || dialog === "newFolder") {
        const clean = ensurePath(pathInput);
        if (!clean) return;
        if (files.some((file) => file.path === clean)) {
          toast.error(t("ed.exists", { name: clean }));
          return;
        }
        await onCreateEntry?.(clean, dialog === "newFolder");
        if (dialog === "newFile") void openFile(clean);
      } else if (dialog === "rename") {
        const clean = ensurePath(pathInput);
        if (!clean) return;
        if (clean === targetPath) {
          closeDialog();
          return;
        }
        if (files.some((file) => file.path === clean)) {
          toast.error(t("ed.exists", { name: clean }));
          return;
        }
        const wasFolder = files.some((file) => file.path.startsWith(`${targetPath}/`));
        await onRenameEntry?.(targetPath, clean, wasFolder);
        setDocs((previous) => {
          const next: Record<string, OpenDoc> = {};
          for (const [key, doc] of Object.entries(previous)) {
            if (key === targetPath) next[clean] = { ...doc, path: clean };
            else if (key.startsWith(`${targetPath}/`)) next[clean + key.slice(targetPath.length)] = { ...doc, path: clean + key.slice(targetPath.length) };
            else next[key] = doc;
          }
          return next;
        });
        setTabOrder((previous) =>
          previous.map((item) =>
            item === targetPath ? clean : item.startsWith(`${targetPath}/`) ? clean + item.slice(targetPath.length) : item,
          ),
        );
        setActivePath((current) =>
          current === targetPath ? clean : current?.startsWith(`${targetPath}/`) ? clean + current.slice(targetPath.length) : current,
        );
      } else if (dialog === "delete") {
        const isFolder = files.some((file) => file.path.startsWith(`${targetPath}/`));
        await onDeleteEntry?.(targetPath, isFolder);
        setDocs((previous) => {
          const next: Record<string, OpenDoc> = {};
          for (const [key, doc] of Object.entries(previous)) {
            if (key === targetPath || key.startsWith(`${targetPath}/`)) continue;
            next[key] = doc;
          }
          return next;
        });
        setTabOrder((previous) => {
          const next = previous.filter((item) => item !== targetPath && !item.startsWith(`${targetPath}/`));
          setActivePath((current) =>
            current && (current === targetPath || current.startsWith(`${targetPath}/`)) ? next[0] ?? null : current,
          );
          return next;
        });
      } else if (dialog === "upload") {
        if (uploads.length === 0) return;
        if (maxFileSize) {
          const oversized = uploads.find((file) => file.size > maxFileSize);
          if (oversized) {
            toast.error(t("repo.tooLarge", { name: baseName(oversized.path) }));
            return;
          }
        }
        const prefix = normalizePath(folderInput);
        await onUploadFiles?.(
          uploads.map((file) => ({ ...file, path: joinPath(prefix, normalizePath(file.path)) })),
          prefix,
        );
        setUploads([]);
      } else if (dialog === "extract") {
        if (!targetPath) return;
        await onExtractArchive?.(targetPath, normalizePath(folderInput));
      }
      setDialog(null);
      setTargetPath("");
      setUploads([]);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDialogBusy(false);
    }
  };

  const addUploads = (incoming: UploadFile[]) => {
    const filtered = incoming.filter((file) => !shouldSkipUploadPath(file.path));
    if (filtered.length === 0) return;
    setUploads((previous) => {
      const map = new Map(previous.map((file) => [file.path, file]));
      for (const file of filtered) map.set(file.path, file);
      return Array.from(map.values());
    });
  };

  const onPickFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const list = event.target.files;
    if (!list) return;
    addUploads(await filesFromInput(list));
    event.target.value = "";
  };

  const onExplorerDrop = async (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragging(false);
    if (!onUploadFiles) return;
    let dropped: UploadFile[] = [];
    try {
      dropped = await filesFromDataTransfer(event.dataTransfer);
    } catch {
      dropped = [];
    }
    setFolderInput(normalizePath(selectedFolder));
    addUploads(dropped);
    setDialog("upload");
  };

  /* ------------------------------ render ------------------------------ */

  const activeDoc = activePath ? docs[activePath] : undefined;
  const activeBytes = useMemo(() => {
    if (!activeDoc || !activeDoc.binary || activeDoc.loading || activeDoc.error || activeDoc.tooLarge) return null;
    try {
      return base64ToBytes(activeDoc.content);
    } catch {
      return null;
    }
  }, [activeDoc]);

  const archiveFiles = useMemo(() => files.filter((file) => isArchivePath(file.path)), [files]);
  const lineCount = useMemo(() => {
    if (!activeDoc || activeDoc.binary || activeDoc.loading || activeDoc.content.length > 400_000) return 0;
    return activeDoc.content.split("\n").length;
  }, [activeDoc]);

  const sortingButtonsDisabled = filesLoading || files.length === 0;

  return (
    <div className="flex h-[calc(100dvh-262px)] min-h-[540px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#070b14]/85 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl lg:h-[calc(100dvh-258px)]">
      <div className="flex items-center gap-3 border-b border-white/[0.07] bg-white/[0.02] px-3 py-2.5 sm:px-4">
        <button
          type="button"
          onClick={() => setSidebarOpen((previous) => !previous)}
          className="btn btn-icon btn-ghost lg:hidden"
          aria-label={t("ed.explorer")}
        >
          <PanelLeft size={17} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{title}</p>
          {subtitle ? <p className="truncate text-[0.72rem] text-slate-400">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-1.5">
          {headerActions}
          {onClose ? (
            <Button size="sm" variant="ghost" onClick={onClose}>
              <X size={14} />
            </Button>
          ) : null}
        </div>
      </div>

      {banner}

      <div className="relative flex min-h-0 flex-1">
        <aside
          className={cn(
            "absolute inset-y-0 start-0 z-30 w-[272px] shrink-0 flex-col border-e border-white/[0.07] bg-[#05080f]/97 backdrop-blur-xl lg:static lg:z-auto lg:flex lg:bg-[#05080f]/70",
            sidebarOpen ? "flex shadow-2xl" : "hidden lg:flex",
          )}
          onDragOver={(event) => {
            if (!onUploadFiles) return;
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onExplorerDrop}
        >
          {sidebarHeader ? <div className="border-b border-white/[0.07] p-3">{sidebarHeader}</div> : null}

          <div className="flex items-center gap-1 px-2 py-2">
            <div className="relative min-w-0 flex-1">
              <Search size={13} className="pointer-events-none absolute inset-y-0 start-2.5 my-auto text-slate-500" />
              <input
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder={t("ed.searchFiles")}
                className="input rounded-xl py-1.5 ps-8 text-[0.78rem]"
              />
            </div>
            {!readOnly ? (
              <>
                <button
                  type="button"
                  className="btn btn-icon btn-ghost"
                  title={t("ed.newFile")}
                  onClick={() => {
                    setPathInput(selectedFolder ? `${selectedFolder}/` : "");
                    setDialog("newFile");
                  }}
                  disabled={sortingButtonsDisabled && false}
                >
                  <FilePlus2 size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-icon btn-ghost"
                  title={t("ed.newFolder")}
                  onClick={() => {
                    setPathInput(selectedFolder ? `${selectedFolder}/` : "");
                    setDialog("newFolder");
                  }}
                >
                  <FolderPlus size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-icon btn-ghost"
                  title={t("ed.uploadFiles")}
                  onClick={() => {
                    setFolderInput(normalizePath(selectedFolder));
                    setUploads([]);
                    setDialog("upload");
                  }}
                >
                  <Upload size={16} />
                </button>
              </>
            ) : null}
            {onRefresh ? (
              <button type="button" className="btn btn-icon btn-ghost" title={t("c.refresh")} onClick={onRefresh}>
                <RefreshCw size={15} className={filesLoading ? "animate-spin" : ""} />
              </button>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
            {filesLoading && files.length === 0 ? (
              <div className="space-y-2 p-3">
                {[0, 1, 2, 3, 4].map((index) => (
                  <div key={index} className="skeleton h-6 w-full" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <p className="px-3 py-6 text-center text-[0.78rem] leading-relaxed text-slate-500">
                {emptyHint ?? t("ed.emptyProject")}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {rows.map((row) => {
                  const isActive = activePath === row.path;
                  const isSelectedFolder = row.isFolder && selectedFolder === row.path;
                  const isCollapsed = collapsed.has(row.path);
                  return (
                    <li key={row.path}>
                      <div
                        className={cn(
                          "group flex items-center gap-1 rounded-lg py-1 pe-1 text-[0.8rem] transition-colors",
                          isActive ? "bg-violet-500/20 text-white" : isSelectedFolder ? "bg-white/[0.07] text-white" : "text-slate-300 hover:bg-white/[0.05]",
                        )}
                        style={{ paddingInlineStart: 4 + (filter ? 0 : row.depth) * 12 }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (row.isFolder) {
                              setSelectedFolder(row.path);
                              setCollapsed((previous) => {
                                const next = new Set(previous);
                                if (next.has(row.path)) next.delete(row.path);
                                else next.add(row.path);
                                return next;
                              });
                            } else {
                              void openFile(row.path);
                            }
                          }}
                          className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-start"
                          title={row.path}
                        >
                          {row.isFolder ? (
                            <>
                              <span className="grid h-3.5 w-3.5 shrink-0 place-items-center text-slate-500">
                                {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                              </span>
                              <FolderGlyph open={!isCollapsed} size={15} />
                            </>
                          ) : (
                            <>
                              <span className="w-3.5 shrink-0" />
                              <FileIcon name={row.path} size={15} />
                            </>
                          )}
                          <span className="truncate">{filter ? row.path : row.name}</span>
                          {dirtyPaths.has(row.path) ? <span className="ms-auto h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" /> : null}
                        </button>

                        <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 max-lg:opacity-70">
                          {row.isFolder && !readOnly ? (
                            <button
                              type="button"
                              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                              title={t("ed.newFile")}
                              onClick={() => {
                                setSelectedFolder(row.path);
                                setPathInput(`${row.path}/`);
                                setDialog("newFile");
                              }}
                            >
                              <Plus size={13} />
                            </button>
                          ) : null}
                          {!row.isFolder && onExtractArchive && isArchivePath(row.path) && !readOnly ? (
                            <button
                              type="button"
                              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                              title={t("repo.extract")}
                              onClick={() => {
                                setTargetPath(row.path);
                                setFolderInput(normalizePath(selectedFolder));
                                setDialog("extract");
                              }}
                            >
                              <Archive size={13} />
                            </button>
                          ) : null}
                          {!row.isFolder && onDownloadEntry ? (
                            <button
                              type="button"
                              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                              title={t("c.download")}
                              onClick={() => void onDownloadEntry(row.path)}
                            >
                              <Download size={13} />
                            </button>
                          ) : null}
                          {!readOnly && onRenameEntry ? (
                            <button
                              type="button"
                              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                              title={t("c.rename")}
                              onClick={() => {
                                setTargetPath(row.path);
                                setPathInput(row.path);
                                setDialog("rename");
                              }}
                            >
                              <Pencil size={13} />
                            </button>
                          ) : null}
                          {!readOnly && onDeleteEntry ? (
                            <button
                              type="button"
                              className="rounded-md p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-200"
                              title={t("c.delete")}
                              onClick={() => {
                                setTargetPath(row.path);
                                setDialog("delete");
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          ) : null}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {selectedFolder && !readOnly ? (
            <div className="border-t border-white/[0.07] px-3 py-2 text-[0.7rem] text-slate-400">
              <span className="chip chip-violet max-w-full">
                <FolderGlyph size={12} /> <span className="truncate">{selectedFolder}</span>
              </span>
            </div>
          ) : null}
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          {tabOrder.length > 0 ? (
            <div className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.07] bg-[#05080f]/60 px-2 py-1.5 no-scrollbar">
              {tabOrder.map((path) => {
                const doc = docs[path];
                if (!doc) return null;
                const dirty = doc.content !== doc.original && !doc.loading;
                const isActive = activePath === path;
                return (
                  <div
                    key={path}
                    className={cn(
                      "group flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[0.78rem] transition",
                      isActive
                        ? "border-violet-400/40 bg-violet-500/15 text-white"
                        : "border-transparent bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-200",
                    )}
                  >
                    <button type="button" onClick={() => setActivePath(path)} className="flex max-w-[170px] items-center gap-1.5">
                      <FileIcon name={path} size={14} />
                      <span className="truncate">{baseName(path)}</span>
                      {dirty ? <span className="h-1.5 w-1.5 rounded-full bg-amber-300" /> : null}
                    </button>
                    <button
                      type="button"
                      onClick={() => closeTab(path)}
                      className="rounded-md p-0.5 text-slate-500 opacity-0 transition hover:bg-white/10 hover:text-white group-hover:opacity-100 max-lg:opacity-70"
                      aria-label={t("ed.closeTab")}
                    >
                      <X size={12} />
                    </button>
                  </div>
                );
              })}

              <div className="ms-auto flex shrink-0 items-center gap-1.5 ps-2">
                {dirtyDocs.length > 0 && activeDoc && activeDoc.content !== activeDoc.original ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    title={t("ed.discard")}
                    onClick={() => {
                      setDocs((previous) => ({
                        ...previous,
                        [activeDoc.path]: { ...activeDoc, content: activeDoc.original },
                      }));
                    }}
                  >
                    <RotateCcw size={14} />
                  </Button>
                ) : null}
                {!readOnly ? (
                  <Button
                    size="sm"
                    variant={dirtyDocs.length > 0 ? "primary" : "default"}
                    onClick={() => void save()}
                    loading={saving}
                    disabled={dirtyDocs.length === 0}
                  >
                    <Save size={14} /> {saveLabel ?? t("c.save")}
                    {dirtyDocs.length > 0 ? <span className="chip border-white/20 bg-black/20 px-1.5">{dirtyDocs.length}</span> : null}
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-auto">
            {!activeDoc ? (
              <div className="grid h-full place-items-center p-6">
                <EmptyState
                  icon={<FileIcon name="file.txt" size={26} preferKind />}
                  title={t("ed.noOpen")}
                  description={`${t("ed.noOpenDesc")} — ${t("ed.welcomeDesc")}`}
                />
              </div>
            ) : activeDoc.loading ? (
              <div className="grid h-full place-items-center p-8">
                <div className="flex flex-col items-center gap-3 text-slate-400">
                  <Spinner size={22} />
                  <span className="text-[0.8rem]">{t("c.loading")}</span>
                </div>
              </div>
            ) : activeDoc.error ? (
              <div className="grid h-full place-items-center p-8">
                <div className="text-center">
                  <p className="text-sm font-bold text-rose-300">{activeDoc.error}</p>
                  <Button size="sm" className="mt-3" onClick={() => void openFile(activeDoc.path)}>
                    <RefreshCw size={14} /> {t("c.retry")}
                  </Button>
                </div>
              </div>
            ) : activeDoc.tooLarge ? (
              <div className="grid h-full place-items-center p-8">
                <div className="max-w-sm text-center">
                  <FileIcon name={activeDoc.path} size={38} preferKind />
                  <p className="mt-3 text-sm font-bold text-white">{t("prev.unavailable")}</p>
                  <p className="mt-1 text-[0.78rem] leading-relaxed text-slate-400">{t("prev.unavailableDesc")}</p>
                  {onDownloadEntry ? (
                    <Button size="sm" className="mt-3" onClick={() => void onDownloadEntry(activeDoc.path)}>
                      <Download size={14} /> {t("c.download")}
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : activeDoc.binary ? (
              <div className="p-4">
                <div className="mb-3 flex items-center gap-2 text-[0.78rem] text-slate-400">
                  <FileIcon name={activeDoc.path} size={16} />
                  <span className="font-semibold text-slate-200">{baseName(activeDoc.path)}</span>
                  <span>· {t("ed.binaryNotEditable")}</span>
                </div>
                <FilePreview path={activeDoc.path} bytes={activeBytes} size={activeDoc.size} onDownload={onDownloadEntry ? () => onDownloadEntry(activeDoc.path) : undefined} />
              </div>
            ) : (
              <CodeEditor
                value={activeDoc.content}
                path={activeDoc.path}
                readOnly={readOnly}
                onChange={(value) => {
                  setDocs((previous) => {
                    const current = previous[activeDoc.path];
                    if (!current) return previous;
                    return { ...previous, [activeDoc.path]: { ...current, content: value } };
                  });
                }}
                onSave={() => void save()}
                fontSize={prefs.fontSize}
                tabSize={prefs.tabSize}
                wordWrap={prefs.wordWrap}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.07] bg-[#05080f]/80 px-3 py-1.5 text-[0.7rem] text-slate-400">
            {activeDoc ? (
              <>
                <span className="max-w-[38vw] truncate font-mono" dir="ltr">
                  {activeDoc.path}
                </span>
                <span>{languageLabel(activeDoc.path)}</span>
                {lineCount > 0 ? <span>{lineCount} {t("ed.lines")}</span> : null}
                {activeDoc.size ? <span>{formatBytes(activeDoc.size)}</span> : null}
              </>
            ) : (
              <span>{t("ed.explorer")}</span>
            )}
            <span className="ms-auto flex items-center gap-3">
              {dirtyDocs.length > 0 ? (
                <span className="text-amber-300">{t("ed.dirty", { n: dirtyDocs.length })}</span>
              ) : (
                <span className="text-emerald-300/80">{t("ed.noDirty")}</span>
              )}
              <span>UTF-8</span>
              <span>{t("ed.tabSize")}: {prefs.tabSize}</span>
              <span>{files.length} {t("c.files")}</span>
            </span>
          </div>
        </section>

        {dragging ? (
          <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-violet-400/70 bg-violet-500/10 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-2 text-violet-100">
              <Upload size={34} />
              <p className="text-sm font-bold">{t("repo.dropHere")}</p>
            </div>
          </div>
        ) : null}
      </div>

      <input ref={fileInputRef} type="file" multiple className="hidden" onChange={onPickFiles} />
      <input
        ref={(element) => {
          folderInputRef.current = element;
          if (element) {
            element.setAttribute("webkitdirectory", "");
            element.setAttribute("directory", "");
          }
        }}
        type="file"
        multiple
        className="hidden"
        onChange={onPickFiles}
      />

      {/* ------------------------------ dialogs ------------------------------ */}

      <Modal
        open={dialog === "upload"}
        onClose={closeDialog}
        title={t("ed.uploadFiles")}
        description={t("repo.dropHint")}
        icon={<Upload size={18} />}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={dialogBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" onClick={() => void submitDialog()} loading={dialogBusy} disabled={uploads.length === 0}>
              {t("c.upload")} {uploads.length > 0 ? `(${uploads.length})` : ""}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`${t("c.folder")} — ${t("c.optional")}`} hint={t("repo.dropHint")}>
            <Input value={folderInput} onChange={(event) => setFolderInput(event.target.value)} placeholder="src/assets" dir="ltr" />
          </Field>

          <div
            className="rounded-2xl border-2 border-dashed border-white/15 bg-white/[0.02] p-5 text-center transition hover:border-violet-400/50"
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={async (event) => {
              event.preventDefault();
              setDragging(false);
              try {
                addUploads(await filesFromDataTransfer(event.dataTransfer));
              } catch {
                /* ignore */
              }
            }}
          >
            <Upload size={26} className="mx-auto text-violet-300" />
            <p className="mt-2 text-sm font-bold text-white">{t("repo.dropHere")}</p>
            <p className="mt-1 text-[0.76rem] text-slate-400">{t("repo.dropHint")}</p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                <FilePlus2 size={14} /> {t("repo.uploadFiles")}
              </Button>
              <Button size="sm" onClick={() => folderInputRef.current?.click()}>
                <FolderPlus size={14} /> {t("repo.uploadFolder")}
              </Button>
            </div>
          </div>

          {uploads.length > 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#060910]/70">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2 text-[0.76rem] text-slate-300">
                <span>{t("repo.selected", { n: uploads.length })}</span>
                <button type="button" className="text-slate-400 hover:text-white" onClick={() => setUploads([])}>
                  {t("c.cancel")}
                </button>
              </div>
              <ul className="max-h-52 overflow-y-auto p-1.5 text-[0.76rem]">
                {uploads.map((file) => (
                  <li key={file.path} className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-white/[0.04]">
                    <FileIcon name={file.path} size={14} />
                    <span className="min-w-0 flex-1 truncate text-slate-300" dir="ltr">
                      {file.path}
                    </span>
                    <span className={cn("shrink-0", file.size > 50 * 1024 * 1024 ? "text-amber-300" : "text-slate-500")}>
                      {formatBytes(file.size)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={dialog === "newFile" || dialog === "newFolder" || dialog === "rename"}
        onClose={closeDialog}
        title={
          dialog === "rename"
            ? t("ed.renameTitle")
            : dialog === "newFolder"
              ? t("ed.newFolderTitle")
              : t("ed.newFileTitle")
        }
        description={dialog === "newFolder" ? t("repo.folderKeep") : t("ed.pathLabel")}
        icon={<FilePlus2 size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={dialogBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" onClick={() => void submitDialog()} loading={dialogBusy}>
              {dialog === "rename" ? t("c.rename") : t("c.create")}
            </Button>
          </>
        }
      >
        <Field label={t("ed.pathLabel")} required>
          <Input
            value={pathInput}
            onChange={(event) => setPathInput(event.target.value)}
            placeholder={dialog === "newFolder" ? "src/components" : "src/app/page.tsx"}
            dir="ltr"
            autoFocus
            onKeyDown={(event) => {
              if (event.key === "Enter") void submitDialog();
            }}
          />
        </Field>
      </Modal>

      <Modal
        open={dialog === "delete"}
        onClose={closeDialog}
        title={t("c.delete")}
        description={t("repo.deleteWarn", { path: targetPath })}
        icon={<Trash2 size={18} />}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={dialogBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="danger" onClick={() => void submitDialog()} loading={dialogBusy}>
              {t("c.delete")}
            </Button>
          </>
        }
      >
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[0.8rem] text-slate-200" dir="ltr">
          {targetPath}
        </p>
      </Modal>

      <Modal
        open={dialog === "extract"}
        onClose={closeDialog}
        title={t("repo.extract")}
        description={t("repo.archiveOnly")}
        icon={<Archive size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={dialogBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" onClick={() => void submitDialog()} loading={dialogBusy}>
              {t("repo.extract")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("c.file")}>
            <Input
              list="gs-archives"
              value={targetPath}
              onChange={(event) => setTargetPath(event.target.value)}
              dir="ltr"
            />
            <datalist id="gs-archives">
              {archiveFiles.map((file) => (
                <option key={file.path} value={file.path} />
              ))}
            </datalist>
          </Field>
          <Field label={`${t("ed.extractHere")} (${t("c.folder")})`}>
            <Input value={folderInput} onChange={(event) => setFolderInput(event.target.value)} placeholder="src" dir="ltr" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
