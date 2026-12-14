"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, GitBranch, KeyRound, Upload } from "lucide-react";
import { toast } from "sonner";
import { EditorWorkspace, type StagedFile } from "@/components/EditorWorkspace";
import { RepoHeader } from "@/components/RepoHeader";
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  Select,
  Skeleton,
  Spinner,
  SpinnerBlock,
  Toggle,
} from "@/components/ui";
import { getBlobBase64, getFullTree, getRepo, listBranches, type CommitUpsert } from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { commitToTarget } from "@/lib/repoActions";
import { useApp } from "@/lib/store";
import type { GHTreeEntry } from "@/lib/types";
import { base64ToUtf8, normalizePath, previewKind, utf8ToBase64 } from "@/lib/utils";
import { filesFromInput, unzipToFiles, type WSFile } from "@/lib/workspace";

const BINARY_KINDS = new Set(["image", "svg", "pdf", "video", "audio", "binary"]);

type DialogState =
  | { kind: "newFile"; dir?: string }
  | { kind: "newFolder"; dir?: string }
  | { kind: "rename"; path: string }
  | { kind: "upload" }
  | null;

export default function RepoEditorPage() {
  return (
    <Suspense fallback={<SpinnerBlock />}>
      <RepoEditor />
    </Suspense>
  );
}

function RepoEditor() {
  const sp = useSearchParams();
  const { t } = useI18n();
  const token = useApp((s) => s.token);
  const owner = sp.get("o") ?? "";
  const repoName = sp.get("r") ?? "";
  const refParam = sp.get("ref") ?? "";
  const pathParam = sp.get("path");

  const [refName, setRefName] = useState(refParam);
  const [reloadKey, setReloadKey] = useState(0);
  const [staged, setStaged] = useState<Record<string, StagedFile>>({});
  const [deleted, setDeleted] = useState<string[]>([]);
  const [initialPath, setInitialPath] = useState<string | null>(pathParam);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [pathInput, setPathInput] = useState("");
  const [message, setMessage] = useState("");
  const [createBranch, setCreateBranch] = useState(false);
  const [branchName, setBranchName] = useState("");
  const [committing, setCommitting] = useState(false);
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
    } catch {
      return { entries: [] as GHTreeEntry[], truncated: false, sha: "" };
    }
  }, [owner, repoName, refName, reloadKey, token], { enabled: Boolean(owner && repoName && refName && token) });

  useEffect(() => {
    if (ctx.data && !refName) setRefName(ctx.data.info.default_branch);
  }, [ctx.data, refName]);

  const entries = useMemo(() => tree.data?.entries ?? [], [tree.data]);
  const entryMap = useMemo(() => new Map(entries.map((entry) => [entry.path, entry])), [entries]);
  const branchList = ctx.data?.branches ?? [];

  const loadFile = async (path: string): Promise<StagedFile> => {
    const entry = entryMap.get(path);
    if (!entry) throw new Error(`${path} · not found`);
    const { base64 } = await getBlobBase64(owner, repoName, entry.sha);
    const binary = BINARY_KINDS.has(previewKind(path));
    return binary ? { content: base64, encoding: "base64" } : { content: base64ToUtf8(base64), encoding: "utf8" };
  };

  const onStage = (path: string, file: StagedFile) => {
    setStaged((prev) => ({ ...prev, [path]: file }));
  };

  const onUnstage = (path: string) => {
    setStaged((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
  };

  const onStageDelete = (path: string) => {
    if (!entryMap.has(path)) {
      onUnstage(path);
      return;
    }
    const impacted = entries.filter((entry) => entry.type === "blob" && (entry.path === path || entry.path.startsWith(`${path}/`)));
    setDeleted((prev) => [...new Set([...prev, ...impacted.map((entry) => entry.path)])]);
    setStaged((prev) => {
      const next = { ...prev };
      for (const entry of impacted) delete next[entry.path];
      return next;
    });
  };

  const onUnstageDelete = (path: string) => {
    setDeleted((prev) => prev.filter((item) => item !== path && !item.startsWith(`${path}/`)));
  };

  const mergeFiles = (files: WSFile[]) => {
    setStaged((prev) => {
      const next = { ...prev };
      for (const file of files) next[file.path] = { content: file.content, encoding: file.encoding };
      return next;
    });
    setDeleted((prev) => prev.filter((path) => !files.some((file) => file.path === path)));
    const first = files[0]?.path;
    if (first) setInitialPath(first);
  };

  const submitPathDialog = async () => {
    if (!dialog || dialog.kind === "upload") return;
    const path = normalizePath(pathInput);
    if (!path) return;

    if (dialog.kind === "newFile") {
      setStaged((prev) => ({ ...prev, [path]: { content: "", encoding: "utf8" } }));
      setInitialPath(path);
      setDialog(null);
      return;
    }
    if (dialog.kind === "newFolder") {
      setStaged((prev) => ({ ...prev, [`${path}/.gitkeep`]: { content: "", encoding: "utf8" } }));
      setDialog(null);
      return;
    }

    // Rename / move
    const from = dialog.path;
    if (from === path) {
      setDialog(null);
      return;
    }
    const impacted = entries.filter((entry) => entry.type === "blob" && (entry.path === from || entry.path.startsWith(`${from}/`)));
    if (!impacted.length) {
      // A staged (new) file that is not on GitHub yet: rename it locally.
      setStaged((prev) => {
        const next = { ...prev };
        const value = next[from];
        if (value) {
          delete next[from];
          next[path] = value;
        }
        return next;
      });
      setInitialPath(path);
      setDialog(null);
      return;
    }
    toast.info(t("common.loading"));
    try {
      const nextStaged: Record<string, StagedFile> = {};
      for (const entry of impacted) {
        const newPath = `${path}${entry.path.slice(from.length)}`;
        const { base64 } = await getBlobBase64(owner, repoName, entry.sha);
        nextStaged[newPath] = BINARY_KINDS.has(previewKind(newPath))
          ? { content: base64, encoding: "base64" }
          : { content: base64ToUtf8(base64), encoding: "utf8" };
      }
      setStaged((prev) => ({ ...prev, ...nextStaged }));
      setDeleted((prev) => [...new Set([...prev, ...impacted.map((entry) => entry.path)])]);
      setInitialPath(path);
      setDialog(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    }
  };

  const handlePicked = async (list: FileList | File[] | null, stripRoot: boolean) => {
    if (!list || !list.length) return;
    const files = await filesFromInput(list, stripRoot);
    mergeFiles(files);
    setDialog(null);
    toast.success(`${files.length} ${t("common.files")}`);
  };

  const handleZip = async (file: File | undefined) => {
    if (!file) return;
    try {
      const result = unzipToFiles(new Uint8Array(await file.arrayBuffer()));
      mergeFiles(result.files);
      setDialog(null);
      toast.success(`${t("editor.extracted")} · ${result.files.length}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    }
  };

  const stagedPaths = Object.keys(staged);
  const changeCount = stagedPaths.length + deleted.filter((path) => !staged[path]).length;

  const commit = async () => {
    if (!changeCount) return;
    const targetBranch = createBranch ? normalizePath(branchName).replace(/\//g, "-") : refName;
    if (!targetBranch) {
      toast.error(t("common.branch"));
      return;
    }
    setCommitting(true);
    try {
      // Text files must be encoded to base64 before hitting the Git Data API.
      const payload: CommitUpsert[] = stagedPaths.map((path) => ({
        path,
        base64: staged[path].encoding === "base64" ? staged[path].content : utf8ToBase64(staged[path].content),
      }));
      const deletes = deleted.filter((path) => !staged[path]);
      const finalMessage = message.trim() || `Update ${changeCount} file(s) via Git Shit`;
      const result = await commitToTarget({
        owner,
        repo: repoName,
        branch: targetBranch,
        createBranch,
        fromBranch: refName,
        message: finalMessage,
        upserts: payload,
        deletes,
      });
      toast.success(`${t("common.commit")} ${result.sha.slice(0, 7)}`, { description: finalMessage });
      setStaged({});
      setDeleted([]);
      setMessage("");
      setCreateBranch(false);
      setBranchName("");
      if (createBranch) {
        setRefName(targetBranch);
        await ctx.refresh();
      }
      setReloadKey((n) => n + 1);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      toast.error(detail.includes("fast forward") ? t("editor.conflict") : detail);
    } finally {
      setCommitting(false);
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
    return <EmptyState icon={<GitBranch className="size-5" />} title={t("repos.title")} />;
  }

  if (ctx.error) return <ErrorState error={ctx.error} onRetry={ctx.refresh} retryLabel={t("common.retry")} />;
  if (!ctx.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-16" />
        <Skeleton className="h-[420px]" />
      </div>
    );
  }

  const { info } = ctx.data;

  return (
    <div>
      <RepoHeader
        owner={owner}
        repo={repoName}
        info={info}
        tab="editor"
        toolbar={
          <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2">
            <GitBranch className="size-3.5 text-muted" />
            <Select
              value={refName}
              onChange={(event) => {
                setRefName(event.target.value);
                setStaged({});
                setDeleted([]);
                setReloadKey((n) => n + 1);
              }}
              className="h-8 w-auto border-0 bg-transparent px-0 text-xs focus:ring-0"
            >
              {branchList.map((branch) => (
                <option key={branch.name} value={branch.name}>
                  {branch.name}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      <div className="card mb-4 p-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_200px_auto] lg:items-end">
          <Field label={t("common.commitMessage")}>
            <Input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={`Update ${changeCount || 0} file(s) via Git Shit`}
            />
          </Field>
          <Field label={t("repo.commitTo")}>
            <Select value={refName} onChange={(event) => setRefName(event.target.value)} disabled={createBranch}>
              {branchList.map((branch) => (
                <option key={branch.name} value={branch.name}>
                  {branch.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button variant="primary" onClick={commit} loading={committing} disabled={changeCount === 0}>
            <Check className="size-4" />
            {t("common.commitChanges")} {changeCount ? `(${changeCount})` : ""}
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Toggle checked={createBranch} onChange={setCreateBranch} label={t("repo.newBranch")} />
          {createBranch ? (
            <Input
              value={branchName}
              onChange={(event) => setBranchName(event.target.value)}
              placeholder="feature/my-change"
              className="h-9 max-w-xs"
              dir="ltr"
            />
          ) : null}
          <span className="ms-auto flex items-center gap-2 text-[11px] text-faint">
            {tree.loading ? <Spinner className="size-3.5" /> : null}
            {t("editor.bigFileNote")}
          </span>
        </div>
      </div>

      <EditorWorkspace
        entries={entries}
        loadFile={loadFile}
        staged={staged}
        deleted={deleted}
        onStage={onStage}
        onUnstage={onUnstage}
        onStageDelete={onStageDelete}
        onUnstageDelete={onUnstageDelete}
        onRenameRequest={(path) => {
          setDialog({ kind: "rename", path });
          setPathInput(path);
        }}
        onDeleteRequest={onStageDelete}
        onNewFileRequest={(dir) => {
          setDialog({ kind: "newFile", dir });
          setPathInput(dir ? `${dir}/` : "");
        }}
        onNewFolderRequest={(dir) => {
          setDialog({ kind: "newFolder", dir });
          setPathInput(dir ? `${dir}/` : "");
        }}
        onUploadRequest={() => setDialog({ kind: "upload" })}
        onRefresh={() => setReloadKey((n) => n + 1)}
        initialPath={initialPath}
        loading={tree.loading}
        reloadKey={reloadKey}
        emptyHint={t("editor.repoSub")}
        footerNote={
          <span>
            {t("editor.repoTitle")} · {owner}/{repoName}@{refName}
          </span>
        }
      />

      <Modal
        open={Boolean(dialog)}
        onClose={() => setDialog(null)}
        title={
          dialog?.kind === "newFile"
            ? t("common.newFile")
            : dialog?.kind === "newFolder"
              ? t("common.newFolder")
              : dialog?.kind === "rename"
                ? t("common.moveTo")
                : t("editor.importTitle")
        }
        description={
          dialog?.kind === "newFolder"
            ? "Git cannot store empty folders, so a .gitkeep placeholder is staged inside."
            : dialog?.kind === "rename"
              ? "The file is re-created at the new path and the old one is removed in the same commit."
              : undefined
        }
        footer={
          dialog?.kind === "upload" ? (
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {t("common.close")}
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {t("common.cancel")}
              </Button>
              <Button variant="primary" onClick={submitPathDialog} disabled={!pathInput.trim()}>
                {t("common.save")}
              </Button>
            </>
          )
        }
      >
        {dialog?.kind === "upload" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <button className="card card-hover flex flex-col items-center gap-2 p-5 text-center" onClick={() => fileInput.current?.click()}>
              <Upload className="size-5 text-accent" />
              <span className="text-xs font-semibold text-fg">{t("common.uploadFiles")}</span>
              <span className="text-[11px] text-muted">{t("editor.importFiles")}</span>
            </button>
            <button className="card card-hover flex flex-col items-center gap-2 p-5 text-center" onClick={() => folderInput.current?.click()}>
              <span className="text-xl">📁</span>
              <span className="text-xs font-semibold text-fg">{t("common.uploadFolder")}</span>
              <span className="text-[11px] text-muted">{t("editor.importFolder")}</span>
            </button>
            <button className="card card-hover flex flex-col items-center gap-2 p-5 text-center" onClick={() => zipInput.current?.click()}>
              <span className="text-xl">🗜️</span>
              <span className="text-xs font-semibold text-fg">{t("common.uploadZip")}</span>
              <span className="text-[11px] text-muted">{t("editor.importZip")}</span>
            </button>
          </div>
        ) : (
          <Field label={t("common.path")}>
            <Input value={pathInput} onChange={(event) => setPathInput(event.target.value)} dir="ltr" autoFocus placeholder="src/components/App.tsx" />
          </Field>
        )}
      </Modal>

      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = event.target.files;
          void handlePicked(files, true).then(() => {
            if (fileInput.current) fileInput.current.value = "";
          });
        }}
      />
      <input
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = event.target.files;
          void handlePicked(files, true).then(() => {
            if (folderInput.current) folderInput.current.value = "";
          });
        }}
        ref={(element) => {
          folderInput.current = element;
          if (element) element.setAttribute("webkitdirectory", "");
        }}
      />
      <input
        ref={zipInput}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          void handleZip(file).then(() => {
            if (zipInput.current) zipInput.current.value = "";
          });
        }}
      />
    </div>
  );
}
