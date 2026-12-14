"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { EditorShell, type DirtyDoc, type EditorEntry, type LoadedFile } from "@/components/EditorShell";
import { RepoPicker, type RepoSelection } from "@/components/RepoPicker";
import { Button, Input, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";
import {
  commitChanges,
  getBlobBytes,
  getFileBytes,
  getRefSha,
  getRepo,
  getTree,
  isEditableText,
  type CommitChange,
  type GhEntry,
  type GhRepo,
} from "@/lib/github";
import { extractArchive } from "@/lib/archive";
import { getRecentRepos } from "@/lib/recent";
import { pushRecentRepo } from "@/lib/recent";
import type { UploadFile } from "@/lib/upload";
import {
  base64ToBytes,
  baseName,
  bytesToBase64,
  bytesToBlob,
  bytesToText,
  downloadBlob,
  errorMessage,
  joinPath,
  looksBinary,
  normalizePath,
} from "@/lib/utils";

function RepoEditorView() {
  const { t } = useI18n();
  const { prefs } = usePrefs();
  const { token, refreshRepos } = useAuth();
  const params = useSearchParams();
  const initialFile = params.get("file") ?? undefined;

  const [selection, setSelection] = useState<RepoSelection>({
    owner: params.get("owner") ?? "",
    repo: params.get("name") ?? "",
    branch: params.get("branch") ?? "",
  });
  const [info, setInfo] = useState<GhRepo | null>(null);
  const [tree, setTree] = useState<GhEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [recent, setRecent] = useState<Array<{ owner: string; repo: string; branch?: string }>>([]);

  const treeRef = useRef(tree);
  treeRef.current = tree;

  const branch = selection.branch || info?.default_branch || "main";

  useEffect(() => {
    setRecent(getRecentRepos().map((item) => ({ owner: item.owner, repo: item.repo, branch: item.branch })));
  }, []);

  const load = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!token || !selection.owner || !selection.repo) return;
      if (!options?.silent) setLoading(true);
      setError(null);
      try {
        const infoData = await getRepo(token, selection.owner, selection.repo);
        setInfo(infoData);
        const target = selection.branch || infoData.default_branch;
        if (!selection.branch) {
          setSelection((previous) => ({ ...previous, branch: target }));
        }
        const sha = await getRefSha(token, selection.owner, selection.repo, target);
        if (!sha) {
          setTree([]);
          return;
        }
        const data = await getTree(token, selection.owner, selection.repo, sha);
        setTree(data.tree.filter((entry) => entry.type === "blob"));
        pushRecentRepo({ owner: selection.owner, repo: selection.repo, branch: target });
      } catch (err) {
        setError(errorMessage(err));
        setTree([]);
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [token, selection.owner, selection.repo, selection.branch],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const files = useMemo<EditorEntry[]>(
    () => tree.map((entry) => ({ path: entry.path, size: entry.size, sha: entry.sha })),
    [tree],
  );

  const runCommit = useCallback(
    async (changes: CommitChange[], commitMessage: string) => {
      if (!token || !selection.owner || !selection.repo) throw new Error(t("ed.pickRepo"));
      if (changes.length === 0) throw new Error(t("repo.noChanges"));
      try {
        await commitChanges(token, {
          owner: selection.owner,
          repo: selection.repo,
          branch,
          message: commitMessage,
          changes,
          defaultBranch: info?.default_branch,
          onProgress: (done, total) => {
            if (total > 3) toast.loading(`${done}/${total}`, { id: "code-commit" });
          },
        });
      } catch (err) {
        throw new Error(t(errorMessage(err)));
      }
      toast.success(t("ed.commitSaved", { branch }));
      await load({ silent: true });
      void refreshRepos();
    },
    [token, selection.owner, selection.repo, branch, info?.default_branch, load, refreshRepos, t],
  );

  const loadFile = useCallback(
    async (path: string): Promise<LoadedFile> => {
      if (!token) throw new Error(t("auth.pat.empty"));
      const entry = treeRef.current.find((item) => item.path === path);
      if (entry?.size !== undefined && entry.size > 8 * 1024 * 1024) {
        return { content: "", binary: false, tooLarge: true, size: entry.size, sha: entry.sha };
      }
      const bytes = await getFileBytes(token, selection.owner, selection.repo, path, branch);
      const binary = !isEditableText(path) || looksBinary(bytes);
      if (binary) {
        return { content: bytesToBase64(bytes), binary: true, size: bytes.length, sha: entry?.sha };
      }
      return { content: bytesToText(bytes), binary: false, size: bytes.length, sha: entry?.sha };
    },
    [token, selection.owner, selection.repo, branch, t],
  );

  const handleSave = useCallback(
    async (dirty: DirtyDoc[]) => {
      const changes: CommitChange[] = dirty.map((doc) => ({
        path: doc.path,
        content: doc.binary ? base64ToBytes(doc.content) : doc.content,
      }));
      const commitMessage = message.trim() || t("repo.commitDefault", { n: dirty.length });
      await runCommit(changes, commitMessage);
      setMessage("");
    },
    [message, runCommit, t],
  );

  const handleCreate = useCallback(
    async (path: string, isFolder: boolean) => {
      const target = isFolder ? `${path}/.gitkeep` : path;
      if (treeRef.current.some((entry) => entry.path === target)) throw new Error(t("ed.exists", { name: target }));
      await runCommit([{ path: target, content: "" }], t("repo.newFileCommit", { path: target }));
      if (!isFolder) {
        await load({ silent: true });
      }
    },
    [runCommit, load, t],
  );

  const handleDelete = useCallback(
    async (path: string, _isFolder: boolean) => {
      const changes: CommitChange[] = treeRef.current
        .filter((entry) => entry.path === path || entry.path.startsWith(`${path}/`))
        .map((entry) => ({ path: entry.path, delete: true }));
      if (changes.length === 0) throw new Error(t("repo.noChanges"));
      await runCommit(changes, `Delete ${path}`);
    },
    [runCommit, t],
  );

  const handleRename = useCallback(
    async (from: string, to: string, _isFolder: boolean) => {
      const affected = treeRef.current.filter((entry) => entry.path === from || entry.path.startsWith(`${from}/`));
      if (affected.length === 0) throw new Error(t("c.notFound"));
      if (affected.some((entry) => entry.path === to)) throw new Error(t("ed.exists", { name: to }));
      const changes: CommitChange[] = affected.flatMap((entry) => [
        { path: to + entry.path.slice(from.length), sha: entry.sha } as CommitChange,
        { path: entry.path, delete: true } as CommitChange,
      ]);
      await runCommit(changes, `Rename ${from} → ${to}`);
    },
    [runCommit, t],
  );

  const handleUpload = useCallback(
    async (incoming: UploadFile[], _folder: string) => {
      const oversized = incoming.find((file) => file.size > 100 * 1024 * 1024);
      if (oversized) throw new Error(t("repo.tooLarge", { name: baseName(oversized.path) }));
      if (incoming.length === 0) throw new Error(t("repo.noChanges"));
      const changes: CommitChange[] = incoming.map((file) => ({
        path: normalizePath(file.path),
        content: file.data,
      }));
      await runCommit(changes, message.trim() || t("repo.uploadCommit", { n: changes.length }));
      setMessage("");
    },
    [message, runCommit, t],
  );

  const handleExtract = useCallback(
    async (path: string, targetFolder: string) => {
      if (!token) throw new Error(t("auth.pat.empty"));
      const entry = treeRef.current.find((item) => item.path === path);
      if (!entry) throw new Error(t("repo.archiveOnly"));
      const bytes = await getBlobBytes(token, selection.owner, selection.repo, entry.sha);
      let extracted;
      try {
        extracted = extractArchive(path, bytes);
      } catch {
        throw new Error(t("repo.archiveOnly"));
      }
      if (extracted.length === 0) throw new Error(t("repo.emptyFolder"));
      const changes: CommitChange[] = extracted.map((item) => ({
        path: joinPath(targetFolder, item.path),
        content: item.data,
      }));
      await runCommit(changes, `${t("repo.extract")}: ${baseName(path)}`);
    },
    [token, selection.owner, selection.repo, runCommit, t],
  );

  const handleDownload = useCallback(
    async (path: string) => {
      if (!token) return;
      try {
        const bytes = await getFileBytes(token, selection.owner, selection.repo, path, branch);
        downloadBlob(bytesToBlob(bytes), baseName(path));
      } catch (err) {
        toast.error(errorMessage(err));
      }
    },
    [token, selection.owner, selection.repo, branch],
  );

  if (!token) {
    return (
      <div className="card mx-auto mt-8 max-w-md p-8 text-center">
        <p className="text-[0.9rem] font-bold text-white">{t("auth.title")}</p>
        <p className="mt-2 text-[0.8rem] leading-relaxed text-slate-400">{t("ed.repoHint")}</p>
        <a href="/" className="btn btn-primary mt-4">
          {t("home.start")}
        </a>
      </div>
    );
  }

  if (!selection.owner || !selection.repo) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="card space-y-4 p-5">
          <div>
            <h1 className="text-xl font-extrabold text-white">{t("nav.repoEditor")}</h1>
            <p className="mt-1 text-[0.84rem] leading-relaxed text-slate-400">{t("ed.repoHint")}</p>
          </div>
          <RepoPicker value={selection} onChange={setSelection} />
          {recent.length > 0 ? (
            <div>
              <p className="label">{t("repo.recent")}</p>
              <div className="flex flex-wrap gap-2">
                {recent.map((item) => (
                  <button
                    key={`${item.owner}/${item.repo}`}
                    type="button"
                    className="chip chip-violet hover:brightness-125"
                    dir="ltr"
                    onClick={() => setSelection({ owner: item.owner, repo: item.repo, branch: item.branch ?? "" })}
                  >
                    {item.owner}/{item.repo}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <p className="flex items-center gap-2 text-[0.75rem] text-slate-500">
            <Link2 size={13} /> {t("ed.pickRepo")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <EditorShell
        key={`${selection.owner}/${selection.repo}/${branch}`}
        title={`${selection.owner}/${selection.repo}`}
        subtitle={`${branch} · ${t("ed.repoHint")}`}
        initialPath={initialFile}
        sidebarHeader={<RepoPicker value={selection} onChange={setSelection} />}
        headerActions={
          <>
            <Input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={t("repo.commitPlaceholder")}
              className="hidden w-52 rounded-xl py-1.5 text-[0.78rem] sm:block"
              aria-label={t("repo.commitMessage")}
            />
            <Button size="sm" variant="ghost" onClick={() => void load()} title={t("c.refresh")}>
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </Button>
          </>
        }
        banner={
          info?.archived ? (
            <div className="border-b border-amber-400/20 bg-amber-500/10 px-4 py-2 text-[0.76rem] text-amber-100">
              {t("repo.archived")} — {t("ed.binaryNotEditable")}
            </div>
          ) : error ? (
            <div className="border-b border-rose-400/20 bg-rose-500/10 px-4 py-2 text-[0.76rem] text-rose-100">
              {t("repo.notFound")}: {t(error)}
            </div>
          ) : null
        }
        files={files}
        filesLoading={loading}
        onRefresh={() => void load()}
        loadFile={loadFile}
        onSave={handleSave}
        onCreateEntry={handleCreate}
        onDeleteEntry={handleDelete}
        onRenameEntry={handleRename}
        onUploadFiles={handleUpload}
        onExtractArchive={handleExtract}
        onDownloadEntry={handleDownload}
        maxFileSize={100 * 1024 * 1024}
        readOnly={info?.archived ?? false}
        saveLabel={t("ed.commitAndSave")}
        emptyHint={tree.length === 0 ? t("repo.emptyRepo") : t("ed.emptyProject")}
      />
    </>
  );
}

export default function RepoEditorPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3">
          <Skeleton className="h-10 w-1/3" />
          <Skeleton className="h-[60vh] w-full rounded-3xl" />
        </div>
      }
    >
      <RepoEditorView />
    </Suspense>
  );
}
