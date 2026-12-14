"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Clock,
  Download,
  FilePlus,
  FolderPlus,
  GitBranch,
  KeyRound,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { FileIcon } from "@/components/FileIcon";
import { FilePreview } from "@/components/FilePreview";
import { FileTree } from "@/components/FileTree";
import { Markdown } from "@/components/Markdown";
import { RepoHeader } from "@/components/RepoHeader";
import { Badge, Button, CopyButton, EmptyState, ErrorState, Field, IconButton, Input, Modal, Select, Skeleton, Spinner, SpinnerBlock, Textarea } from "@/components/ui";
import {
  GhError,
  getBlobBase64,
  getFullTree,
  getLanguages,
  getReadme,
  getRepo,
  listBranches,
  listCommits,
} from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { createFileInRepo, createFolderInRepo, deleteInRepo, pushFiles, renameInRepo } from "@/lib/repoActions";
import { useApp } from "@/lib/store";
import type { GHCommit, GHTreeEntry } from "@/lib/types";
import { base64ToBytes, base64ToUtf8, basename, formatBytes, langColor, mimeFor, normalizePath, shortSha, timeAgo } from "@/lib/utils";
import { downloadBytes, filesFromInput, readDroppedFiles, unzipToFiles, type WSFile } from "@/lib/workspace";

type DialogState =
  | { kind: "newFile"; path?: string }
  | { kind: "newFolder"; path?: string }
  | { kind: "rename"; path: string; type: "blob" | "tree" }
  | { kind: "delete"; path: string; type: "blob" | "tree" }
  | null;

export default function RepoPage() {
  return (
    <Suspense fallback={<SpinnerBlock />}>
      <RepoBrowser />
    </Suspense>
  );
}

function RepoBrowser() {
  const sp = useSearchParams();
  const { t, lang } = useI18n();
  const token = useApp((s) => s.token);
  const addRecent = useApp((s) => s.addRecent);
  const owner = sp.get("o") ?? "";
  const repoName = sp.get("r") ?? "";
  const refFromQuery = sp.get("ref") ?? "";

  const [refName, setRefName] = useState(refFromQuery);
  const [reload, setReload] = useState(0);
  const [selectedPath, setSelectedPath] = useState<string | null>(sp.get("path"));
  const [fileContent, setFileContent] = useState<{ path: string; base64: string; size: number } | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [pathInput, setPathInput] = useState("");
  const [contentInput, setContentInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);

  const ctx = useAsync(async () => {
    const [info, branches] = await Promise.all([getRepo(owner, repoName), listBranches(owner, repoName)]);
    return { info, branches };
  }, [owner, repoName, token], { enabled: Boolean(owner && repoName && token) });

  const tree = useAsync(async () => {
    try {
      return await getFullTree(owner, repoName, refName);
    } catch (error) {
      if (error instanceof GhError && (error.status === 409 || error.status === 404)) {
        return { entries: [] as GHTreeEntry[], truncated: false, sha: "" };
      }
      throw error;
    }
  }, [owner, repoName, refName, reload, token], { enabled: Boolean(owner && repoName && refName && token) });

  const readme = useAsync(() => getReadme(owner, repoName, refName), [owner, repoName, refName, reload, token], {
    enabled: Boolean(owner && repoName && refName && token),
  });
  const languages = useAsync(() => getLanguages(owner, repoName), [owner, repoName, token], {
    enabled: Boolean(owner && repoName && token),
  });
  const commits = useAsync(() => listCommits(owner, repoName, { sha: refName, perPage: 8 }), [owner, repoName, refName, reload, token], {
    enabled: Boolean(owner && repoName && refName && token),
  });

  const entries = useMemo(() => tree.data?.entries ?? [], [tree.data]);

  useEffect(() => {
    if (ctx.data && !refName) setRefName(ctx.data.info.default_branch);
  }, [ctx.data, refName]);

  useEffect(() => {
    if (owner && repoName && token) addRecent(owner, repoName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, repoName, token]);

  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.path === selectedPath && entry.type === "blob"),
    [entries, selectedPath],
  );

  useEffect(() => {
    if (!selectedPath || !selectedEntry) {
      setFileContent(null);
      setFileError(null);
      return;
    }
    let alive = true;
    setFileLoading(true);
    setFileError(null);
    getBlobBase64(owner, repoName, selectedEntry.sha)
      .then(({ base64, size }) => {
        if (alive) {
          setFileContent({ path: selectedPath, base64, size });
          setFileLoading(false);
        }
      })
      .catch((error) => {
        if (alive) {
          setFileError(error instanceof Error ? error.message : String(error));
          setFileLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [selectedPath, selectedEntry, owner, repoName]);

  const refresh = () => setReload((n) => n + 1);

  const run = async (label: string, work: () => Promise<unknown>, after?: () => void) => {
    setBusy(label);
    try {
      await work();
      toast.success(label);
      after?.();
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setBusy(null);
    }
  };

  const openDialog = (next: DialogState, prefill = "") => {
    setDialog(next);
    setPathInput(prefill);
    setContentInput("");
  };

  const submitDialog = async () => {
    if (!dialog) return;
    const path = normalizePath(pathInput);
    if (!path) {
      toast.error(t("common.path"));
      return;
    }
    if (dialog.kind === "newFile") {
      await run(t("repo.createdMsg"), () => createFileInRepo(owner, repoName, refName, path, contentInput), () => {
        setDialog(null);
        setSelectedPath(path);
      });
    } else if (dialog.kind === "newFolder") {
      await run(t("repo.createdMsg"), () => createFolderInRepo(owner, repoName, refName, path), () => setDialog(null));
    } else if (dialog.kind === "rename") {
      await run(t("repo.renamed"), () => renameInRepo(owner, repoName, refName, entries, dialog.path, path), () => {
        setDialog(null);
        if (selectedPath === dialog.path) setSelectedPath(path);
      });
    } else if (dialog.kind === "delete") {
      await run(t("repo.deleted"), () => deleteInRepo(owner, repoName, refName, entries, dialog.path), () => {
        setDialog(null);
        if (selectedPath === dialog.path || selectedPath?.startsWith(`${dialog.path}/`)) setSelectedPath(null);
      });
    }
  };

  const uploadFiles = async (files: WSFile[], label: string) => {
    if (!files.length) {
      toast.error(t("common.empty"));
      return;
    }
    await run(label, () => pushFiles(owner, repoName, refName, files, `Upload ${files.length} file(s) via Git Shit`));
  };

  const onPickFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    if (!input.files?.length) return;
    const files = await filesFromInput(input.files, true);
    input.value = "";
    await uploadFiles(files, `${t("repo.uploaded")} · ${files.length}`);
  };

  const onPickZip = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const buffer = new Uint8Array(await file.arrayBuffer());
    input.value = "";
    try {
      const result = unzipToFiles(buffer);
      if (result.skipped.length) toast.warning(`${result.skipped.length} file(s) were too large and were skipped`);
      await uploadFiles(result.files, `${t("editor.extracted")} · ${result.files.length}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read the ZIP archive");
    }
  };

  const onDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!owner || !repoName) return;
    try {
      const dropped = Array.from(event.dataTransfer.files ?? []);
      const zip = dropped.length === 1 && dropped[0].name.toLowerCase().endsWith(".zip");
      if (zip) {
        const buffer = new Uint8Array(await dropped[0].arrayBuffer());
        const result = unzipToFiles(buffer);
        await uploadFiles(result.files, `${t("editor.extracted")} · ${result.files.length}`);
        return;
      }
      const files = await readDroppedFiles(event.dataTransfer);
      await uploadFiles(files, `${t("repo.uploaded")} · ${files.length}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    }
  };

  if (!token) {
    return (
      <EmptyState
        icon={<KeyRound className="size-5" />}
        title={t("common.authRequired")}
        description={t("auth.subtitle")}
        action={
          <Link href="/login">
            <Button variant="primary">{t("common.signIn")}</Button>
          </Link>
        }
      />
    );
  }

  if (!owner || !repoName) {
    return <EmptyState icon={<GitBranch className="size-5" />} title={t("repos.title")} description={t("repo.noReadme")} action={<Link href="/repos"><Button variant="primary">{t("repos.title")}</Button></Link>} />;
  }

  if (ctx.error) return <ErrorState error={ctx.error} onRetry={ctx.refresh} retryLabel={t("common.retry")} />;

  if (!ctx.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  const { info, branches } = ctx.data;
  const isEmptyRepo = info.size === 0 && entries.length === 0;
  const languageList = Object.entries(languages.data ?? {});
  const languageTotal = languageList.reduce((sum, [, value]) => sum + value, 0) || 1;
  const editorHref = `/repo/editor?o=${encodeURIComponent(owner)}&r=${encodeURIComponent(repoName)}&ref=${encodeURIComponent(refName)}${selectedPath ? `&path=${encodeURIComponent(selectedPath)}` : ""}`;

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={onDrop}
      className="relative"
    >
      <RepoHeader
        owner={owner}
        repo={repoName}
        info={info}
        tab="code"
        toolbar={
          <>
            <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2">
              <GitBranch className="size-3.5 text-muted" />
              <Select
                value={refName}
                onChange={(event) => {
                  setRefName(event.target.value);
                  setSelectedPath(null);
                }}
                className="h-8 w-auto border-0 bg-transparent px-0 text-xs focus:ring-0"
              >
                {branches.map((branch) => (
                  <option key={branch.name} value={branch.name}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </div>
            <Link href={editorHref}>
              <Button size="sm" variant="primary">
                <Pencil className="size-3.5" />
                {t("repo.editor")}
              </Button>
            </Link>
          </>
        }
      />

      {busy ? (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-xs font-medium text-accent">
          <Spinner className="text-accent" /> {t("common.working")} — {busy}
        </div>
      ) : null}

      {dragging ? (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-3xl border-2 border-dashed border-accent bg-accent/10 backdrop-blur-sm">
          <p className="rounded-2xl border border-line bg-surface px-5 py-3 text-sm font-semibold text-fg shadow-xl">{t("repo.dropHint")}</p>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)_300px]">
        <aside className="card flex max-h-[70vh] min-h-[320px] flex-col p-2 xl:sticky xl:top-20 xl:max-h-[calc(100vh-170px)]">
          <div className="mb-2 flex items-center gap-1 px-1">
            <IconButton label={t("common.newFile")} onClick={() => openDialog({ kind: "newFile" })}>
              <FilePlus className="size-4" />
            </IconButton>
            <IconButton label={t("common.newFolder")} onClick={() => openDialog({ kind: "newFolder" })}>
              <FolderPlus className="size-4" />
            </IconButton>
            <IconButton label={t("common.uploadFiles")} onClick={() => fileInput.current?.click()}>
              <Upload className="size-4" />
            </IconButton>
            <IconButton label={t("common.refresh")} onClick={refresh}>
              <RefreshCw className="size-4" />
            </IconButton>
            <span className="ms-auto pe-1 text-[10px] text-faint">
              {entries.filter((entry) => entry.type === "blob").length} {t("common.files")}
            </span>
          </div>
          <FileTree
            entries={entries}
            activePath={selectedPath}
            loading={tree.loading}
            onSelect={(entry) => {
              if (entry.type === "blob") setSelectedPath(entry.path);
            }}
            onRename={(path) => {
              const entry = entries.find((item) => item.path === path);
              openDialog({ kind: "rename", path, type: entry?.type === "tree" ? "tree" : "blob" }, path);
            }}
            onDelete={(path) => {
              const entry = entries.find((item) => item.path === path);
              openDialog({ kind: "delete", path, type: entry?.type === "tree" ? "tree" : "blob" });
            }}
            onNewFile={(dir) => openDialog({ kind: "newFile" }, dir ? `${dir}/` : "")}
            onNewFolder={(dir) => openDialog({ kind: "newFolder" }, dir ? `${dir}/` : "")}
            className="min-h-0 flex-1"
          />
          <div className="mt-2 grid grid-cols-3 gap-1 border-t border-line pt-2">
            <Button size="xs" variant="ghost" onClick={() => fileInput.current?.click()} title={t("common.uploadFiles")}>
              <Upload className="size-3.5" />
            </Button>
            <Button size="xs" variant="ghost" onClick={() => folderInput.current?.click()} title={t("common.uploadFolder")}>
              <span className="text-xs">📁</span>
            </Button>
            <Button size="xs" variant="ghost" onClick={() => zipInput.current?.click()} title={t("common.uploadZip")}>
              <span className="text-xs">🗜️</span>
            </Button>
          </div>
          <input ref={fileInput} type="file" multiple hidden onChange={onPickFiles} />
          <input
            type="file"
            multiple
            hidden
            onChange={onPickFiles}
            ref={(element) => {
              folderInput.current = element;
              if (element) element.setAttribute("webkitdirectory", "");
            }}
          />
          <input ref={zipInput} type="file" accept=".zip,application/zip" hidden onChange={onPickZip} />
        </aside>

        <section className="min-w-0 space-y-4">
          {tree.data?.truncated ? (
            <div className="flex items-start gap-2 rounded-xl border border-warn/30 bg-warn/5 p-3 text-xs text-warn">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {t("repo.truncated")}
            </div>
          ) : null}

          {isEmptyRepo ? (
            <EmptyState
              icon={<Upload className="size-5" />}
              title={t("common.empty")}
              description={t("repo.dropHint")}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" onClick={() => fileInput.current?.click()}>
                    <Upload className="size-4" />
                    {t("common.uploadFiles")}
                  </Button>
                  <Button variant="secondary" onClick={() => folderInput.current?.click()}>
                    {t("common.uploadFolder")}
                  </Button>
                  <Button variant="secondary" onClick={() => openDialog({ kind: "newFile" }, "README.md")}>
                    <FilePlus className="size-4" />
                    {t("common.newFile")}
                  </Button>
                </div>
              }
            />
          ) : null}

          {selectedPath && selectedEntry ? (
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
                <FileIcon path={selectedPath} size={18} />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-fg" dir="ltr">
                  {selectedPath}
                </span>
                <div className="flex items-center gap-1">
                  {fileContent ? (
                    <IconButton
                      label={t("common.download")}
                      onClick={() => downloadBytes(base64ToBytes(fileContent.base64), basename(selectedPath), mimeFor(selectedPath))}
                    >
                      <Download className="size-4" />
                    </IconButton>
                  ) : null}
                  <CopyButton size="xs" text={selectedPath} label={t("common.copy")} />
                  <Link href={editorHref}>
                    <Button size="xs" variant="secondary">
                      <Pencil className="size-3.5" />
                      {t("common.edit")}
                    </Button>
                  </Link>
                  <IconButton label={t("common.rename")} onClick={() => openDialog({ kind: "rename", path: selectedPath, type: "blob" }, selectedPath)}>
                    <Pencil className="size-3.5" />
                  </IconButton>
                  <IconButton label={t("common.delete")} className="text-danger" onClick={() => openDialog({ kind: "delete", path: selectedPath, type: "blob" })}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </div>
              <div className="p-3">
                {fileLoading ? (
                  <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted">
                    <Spinner /> {t("common.loading")}
                  </div>
                ) : fileError ? (
                  <ErrorState error={fileError} />
                ) : fileContent ? (
                  <FilePreview path={selectedPath} base64={fileContent.base64} size={fileContent.size} />
                ) : null}
              </div>
              {fileContent ? (
                <div className="flex flex-wrap items-center gap-3 border-t border-line bg-elev/30 px-3 py-2 text-[11px] text-faint">
                  <span>{formatBytes(fileContent.size)}</span>
                  <span>sha {shortSha(selectedEntry.sha)}</span>
                  <span>{previewLabel(selectedPath)}</span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="card p-5">
              {readme.loading ? (
                <div className="space-y-2">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton key={index} className="h-4" />
                  ))}
                </div>
              ) : readme.data ? (
                <>
                  <div className="mb-3 flex items-center gap-2 border-b border-line pb-3 text-xs font-medium text-muted">
                    <FileIcon path={readme.data.path} size={18} />
                    <span dir="ltr">{readme.data.path}</span>
                  </div>
                  <Markdown>{base64ToUtf8(readme.data.base64)}</Markdown>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <FileIcon path="README.md" size={36} />
                  <p className="max-w-sm text-sm text-muted">{t("repo.noReadme")}</p>
                  <Button variant="primary" size="sm" onClick={() => openDialog({ kind: "newFile" }, "README.md")}>
                    <FilePlus className="size-4" />
                    {t("common.newFile")}
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="card p-4 xl:hidden">
            <AboutPanel info={info} languages={languageList} total={languageTotal} lang={lang} />
            <CommitsPanel commits={commits.data ?? []} lang={lang} loading={commits.loading} />
          </div>
        </section>

        <aside className="hidden space-y-4 xl:block">
          <div className="card p-4">
            <AboutPanel info={info} languages={languageList} total={languageTotal} lang={lang} />
          </div>
          <div className="card p-4">
            <CommitsPanel commits={commits.data ?? []} lang={lang} loading={commits.loading} />
          </div>
        </aside>
      </div>

      <Modal
        open={Boolean(dialog)}
        onClose={() => setDialog(null)}
        title={
          dialog?.kind === "newFile"
            ? t("common.newFile")
            : dialog?.kind === "newFolder"
              ? t("common.newFolder")
              : dialog?.kind === "rename"
                ? t("common.rename")
                : t("common.delete")
        }
        description={
          dialog?.kind === "rename"
            ? t("common.moveTo")
            : dialog?.kind === "delete"
              ? t("common.confirmDelete")
              : dialog?.kind === "newFolder"
                ? "Git cannot store empty folders, so a .gitkeep placeholder is added inside."
                : `${t("repo.commitTo")} ${refName}`
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant={dialog?.kind === "delete" ? "danger" : "primary"}
              loading={Boolean(busy)}
              disabled={(!pathInput.trim() && dialog?.kind !== "delete")}
              onClick={submitDialog}
            >
              {dialog?.kind === "delete" ? t("common.delete") : t("common.save")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {dialog?.kind === "delete" ? (
            <div className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs text-danger" dir="ltr">
              {dialog.path}
              {dialog.type === "tree" ? " (folder + all files inside)" : ""}
            </div>
          ) : (
            <Field label={t("common.path")} hint={dialog?.kind === "rename" ? t("repo.renamed") : "Use / to create folders"}>
              <Input value={pathInput} onChange={(event) => setPathInput(event.target.value)} placeholder="src/components/App.tsx" dir="ltr" autoFocus />
            </Field>
          )}
          {dialog?.kind === "newFile" ? (
            <Field label={t("common.description")}>
              <Textarea
                value={contentInput}
                onChange={(event) => setContentInput(event.target.value)}
                rows={8}
                dir="ltr"
                className="font-mono text-xs"
                placeholder="// file content"
              />
            </Field>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

function previewLabel(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return ext ? `.${ext}` : "file";
}

function AboutPanel({
  info,
  languages,
  total,
  lang,
}: {
  info: { description: string | null; homepage: string | null; topics?: string[]; stargazers_count: number; forks_count: number; open_issues_count: number; default_branch: string; license: { name: string } | null };
  languages: [string, number][];
  total: number;
  lang: "en" | "ar";
}) {
  const { t } = useI18n();
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold text-muted">{t("repo.about")}</h3>
      <p className="text-xs leading-relaxed text-muted">{info.description || t("common.noDescription")}</p>
      {info.homepage ? (
        <a href={info.homepage} target="_blank" rel="noreferrer" className="mt-2 block truncate text-xs text-accent hover:underline" dir="ltr">
          {info.homepage}
        </a>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-faint">
        <span>
          {info.stargazers_count} {t("common.stars")}
        </span>
        <span>
          {info.forks_count} {t("common.forks")}
        </span>
        <span>
          {info.open_issues_count} {t("common.issues")}
        </span>
      </div>
      {info.topics?.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {info.topics.slice(0, 10).map((topic) => (
            <Badge key={topic} tone="accent">
              {topic}
            </Badge>
          ))}
        </div>
      ) : null}
      {languages.length ? (
        <div className="mt-4">
          <div className="flex h-2 overflow-hidden rounded-full">
            {languages
              .sort((a, b) => b[1] - a[1])
              .map(([name, value]) => (
                <span key={name} style={{ width: `${(value / total) * 100}%`, background: langColor(name) }} />
              ))}
          </div>
          <div className="mt-2 space-y-1">
            {languages.slice(0, 5).map(([name, value]) => (
              <div key={name} className="flex items-center gap-2 text-[11px] text-muted">
                <span className="size-2 rounded-full" style={{ background: langColor(name) }} />
                <span className="flex-1 truncate">{name}</span>
                <span>{((value / total) * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <p className="mt-3 text-[10px] text-faint">
        {t("common.defaultBranch")}: {info.default_branch}
        {info.license?.name ? ` · ${info.license.name}` : ""}
        <span className="sr-only">{lang}</span>
      </p>
    </div>
  );
}

function CommitsPanel({ commits, lang, loading }: { commits: GHCommit[]; lang: "en" | "ar"; loading?: boolean }) {
  const { t } = useI18n();
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted">
        <Clock className="size-3.5" />
        {t("common.commits")}
      </h3>
      {loading && !commits.length ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-8" />
          ))}
        </div>
      ) : commits.length === 0 ? (
        <p className="text-[11px] text-faint">{t("common.empty")}</p>
      ) : (
        <ul className="space-y-2.5">
          {commits.map((commit) => (
            <li key={commit.sha} className="flex items-start gap-2">
              {commit.author?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={commit.author.avatar_url} alt="" className="mt-0.5 size-5 shrink-0 rounded-md" />
              ) : (
                <span className="mt-0.5 size-5 shrink-0 rounded-md bg-elev" />
              )}
              <div className="min-w-0">
                <p className="line-clamp-2 text-[11px] leading-relaxed text-fg">{commit.commit.message.split("\n")[0]}</p>
                <p className="mt-0.5 text-[10px] text-faint">
                  {shortSha(commit.sha)} · {timeAgo(commit.commit.author?.date ?? new Date().toISOString(), lang)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
