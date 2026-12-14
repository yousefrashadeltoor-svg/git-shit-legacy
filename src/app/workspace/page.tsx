"use client";

import { CloudUpload, Download, FilePlus, FolderPlus, HardDrive, Plus, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { EditorWorkspace, type StagedFile } from "@/components/EditorWorkspace";
import { Badge, Button, Field, GithubMark, Input, Modal, PageHeader, Select, Textarea, Toggle } from "@/components/ui";
import { createRepo, listBranches, listUserRepos, type CommitUpsert } from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { commitToTarget } from "@/lib/repoActions";
import { useApp } from "@/lib/store";
import type { GHRepo } from "@/lib/types";
import { normalizePath, utf8ToBase64 } from "@/lib/utils";
import {
  deleteProject,
  downloadBytes,
  filesFromInput,
  loadProject,
  projectToZip,
  readDroppedFiles,
  saveProject,
  unzipToFiles,
  type WSFile,
} from "@/lib/workspace";

const LOCAL_ID = "local";
const MAX_FILES = 1500;

type DialogKind = "newFile" | "newFolder" | "rename" | "import" | "push" | "newProject" | null;

function remapFiles(record: Record<string, WSFile>, from: string, to: string): Record<string, WSFile> {
  const next: Record<string, WSFile> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === from) next[to] = { ...value, path: to };
    else if (key.startsWith(`${from}/`)) {
      const newPath = `${to}${key.slice(from.length)}`;
      next[newPath] = { ...value, path: newPath };
    } else next[key] = value;
  }
  return next;
}

function remapStaged(record: Record<string, StagedFile>, from: string, to: string): Record<string, StagedFile> {
  const next: Record<string, StagedFile> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === from) next[to] = value;
    else if (key.startsWith(`${from}/`)) next[`${to}${key.slice(from.length)}`] = value;
    else next[key] = value;
  }
  return next;
}

function textSize(content: string) {
  return new TextEncoder().encode(content).length;
}

export default function WorkspacePage() {
  const { t } = useI18n();
  const router = useRouter();
  const token = useApp((s) => s.token);
  const user = useApp((s) => s.user);

  const [name, setName] = useState("my-project");
  const [files, setFiles] = useState<Record<string, WSFile>>({});
  const [staged, setStaged] = useState<Record<string, StagedFile>>({});
  const [deleted, setDeleted] = useState<string[]>([]);
  const [trash, setTrash] = useState<Record<string, WSFile>>({});
  const [loaded, setLoaded] = useState(false);
  const [initialPath, setInitialPath] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [pathInput, setPathInput] = useState("");
  const [dialogTarget, setDialogTarget] = useState<string>("");
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  // Push dialog
  const [pushMode, setPushMode] = useState<"new" | "existing">("new");
  const [newRepoName, setNewRepoName] = useState("my-project");
  const [newRepoDesc, setNewRepoDesc] = useState("");
  const [newRepoPrivate, setNewRepoPrivate] = useState(false);
  const [targetRepo, setTargetRepo] = useState("");
  const [targetBranch, setTargetBranch] = useState("main");
  const [branchOptions, setBranchOptions] = useState<string[]>([]);
  const [createBranch, setCreateBranch] = useState(false);
  const [branchInput, setBranchInput] = useState("");
  const [pushMessage, setPushMessage] = useState("");
  const [pushing, setPushing] = useState(false);

  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);

  const reposQuery = useAsync<GHRepo[]>(() => listUserRepos(), [token, dialog], {
    enabled: Boolean(token && dialog === "push"),
  });

  /* ------------------------------ persistence ------------------------------ */
  useEffect(() => {
    let alive = true;
    loadProject(LOCAL_ID)
      .then((project) => {
        if (!alive) return;
        if (project) {
          setFiles(project.files);
          setName(project.name || "my-project");
        }
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => {
      void saveProject({ id: LOCAL_ID, name, files, updatedAt: Date.now() })
        .then(() => setSaving(false))
        .catch(() => toast.error("Could not save to IndexedDB (storage full?)"));
    }, 700);
    return () => clearTimeout(id);
  }, [files, name, loaded]);

  useEffect(() => {
    if (dialog === "push" && newRepoName === "my-project") setNewRepoName(name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  useEffect(() => {
    if (!targetRepo) {
      setBranchOptions([]);
      return;
    }
    const [ownerLogin, repoName] = targetRepo.split("/");
    let alive = true;
    listBranches(ownerLogin, repoName)
      .then((branches) => {
        if (!alive) return;
        const names = branches.map((branch) => branch.name);
        setBranchOptions(names);
        setTargetBranch(names.includes("main") ? "main" : (names[0] ?? "main"));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [targetRepo]);

  const entries = useMemo<TreeEntry[]>(
    () => Object.values(files).map((file) => ({ path: file.path, type: "blob" as const, size: file.size })),
    [files],
  );

  const totalSize = useMemo(() => Object.values(files).reduce((sum, file) => sum + file.size, 0), [files]);

  /* -------------------------------- editing -------------------------------- */
  const loadFile = async (path: string): Promise<StagedFile> => {
    const file = files[path];
    if (!file) throw new Error(`${path} not found`);
    return { content: file.content, encoding: file.encoding };
  };

  const stage = (path: string, file: StagedFile) => {
    setStaged((prev) => ({ ...prev, [path]: file }));
    setFiles((prev) => ({
      ...prev,
      [path]: {
        path,
        content: file.content,
        encoding: file.encoding,
        size: file.encoding === "base64" ? Math.floor((file.content.length * 3) / 4) : textSize(file.content),
        updatedAt: Date.now(),
      },
    }));
  };

  const unstage = (path: string) => {
    setStaged((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
  };

  const removePath = (path: string) => {
    const removed: Record<string, WSFile> = {};
    setFiles((prev) => {
      const next: Record<string, WSFile> = {};
      for (const [key, value] of Object.entries(prev)) {
        if (key === path || key.startsWith(`${path}/`)) removed[key] = value;
        else next[key] = value;
      }
      return next;
    });
    setTrash((prev) => ({ ...prev, ...removed }));
    setStaged((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(prev)) if (key === path || key.startsWith(`${path}/`)) delete next[key];
      return next;
    });
    const removedKeys = Object.keys(removed);
    if (removedKeys.length) setDeleted((prev) => [...new Set([...prev, ...removedKeys])]);
  };

  const restorePath = (path: string) => {
    setTrash((prev) => {
      const next = { ...prev };
      const restore: Record<string, WSFile> = {};
      for (const [key, value] of Object.entries(prev)) {
        if (key === path) {
          restore[key] = value;
          delete next[key];
        }
      }
      if (Object.keys(restore).length) setFiles((current) => ({ ...current, ...restore }));
      return next;
    });
    setDeleted((prev) => prev.filter((item) => item !== path));
  };

  const addFiles = (incoming: WSFile[]) => {
    if (!incoming.length) return;
    setFiles((prev) => {
      const next = { ...prev };
      for (const file of incoming) next[file.path] = file;
      return next;
    });
    setStaged((prev) => {
      const next = { ...prev };
      for (const file of incoming) next[file.path] = { content: file.content, encoding: file.encoding };
      return next;
    });
    setDeleted((prev) => prev.filter((path) => !incoming.some((file) => file.path === path)));
    setInitialPath(incoming[0].path);
  };

  const submitPath = () => {
    const path = normalizePath(pathInput);
    if (!path) return;
    if (dialog === "newFile") {
      const file: WSFile = { path, content: "", encoding: "utf8", size: 0, updatedAt: Date.now() };
      addFiles([file]);
    } else if (dialog === "newFolder") {
      addFiles([{ path: `${path}/.gitkeep`, content: "", encoding: "utf8", size: 0, updatedAt: Date.now() }]);
    } else if (dialog === "rename") {
      const from = dialogTarget;
      if (from && from !== path) {
        setFiles((prev) => remapFiles(prev, from, path));
        setStaged((prev) => remapStaged(prev, from, path));
        setDeleted((prev) => prev.map((item) => (item === from ? path : item.startsWith(`${from}/`) ? `${path}${item.slice(from.length)}` : item)));
        setInitialPath(path);
      }
    }
    setDialog(null);
  };

  const pickFiles = async (list: FileList | File[] | null, stripRoot: boolean) => {
    if (!list || !list.length) return;
    const incoming = await filesFromInput(list, stripRoot);
    if (incoming.length > MAX_FILES) {
      toast.error(`Too many files (${incoming.length}). Limit is ${MAX_FILES} per import.`);
      return;
    }
    addFiles(incoming);
    toast.success(`${incoming.length} ${t("common.files")}`);
    setDialog(null);
  };

  const pickZip = async (file: File | undefined) => {
    if (!file) return;
    try {
      const result = unzipToFiles(new Uint8Array(await file.arrayBuffer()));
      addFiles(result.files);
      toast.success(`${t("editor.extracted")} · ${result.files.length}`);
      if (result.skipped.length) toast.warning(`${result.skipped.length} file(s) were too large and were skipped`);
      setDialog(null);
    } catch {
      toast.error("Could not read the ZIP archive");
    }
  };

  const onDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    try {
      const dropped = Array.from(event.dataTransfer.files ?? []);
      if (dropped.length === 1 && dropped[0].name.toLowerCase().endsWith(".zip")) {
        await pickZip(dropped[0]);
        return;
      }
      const incoming = await readDroppedFiles(event.dataTransfer);
      addFiles(incoming);
      toast.success(`${incoming.length} ${t("common.files")}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    }
  };

  const downloadZip = () => {
    if (!Object.keys(files).length) {
      toast.error(t("editor.emptyProject"));
      return;
    }
    downloadBytes(projectToZip(files), `${name || "project"}.zip`, "application/zip");
    toast.success(t("editor.zipDone"));
  };

  const newProject = async () => {
    setFiles({});
    setStaged({});
    setDeleted([]);
    setTrash({});
    setName("my-project");
    setInitialPath(null);
    await deleteProject(LOCAL_ID);
    setDialog(null);
  };

  const push = async () => {
    if (!user) return;
    setPushing(true);
    try {
      const message = pushMessage.trim() || `Push ${Object.keys(staged).length || Object.keys(files).length} file(s) from Git Shit`;
      let ownerLogin = user.login;
      let repo = newRepoName;
      let branch = "main";
      let fromBranch: string | undefined;
      let createNewBranch = false;

      if (pushMode === "new") {
        if (!newRepoName.trim()) throw new Error(t("common.repoName"));
        const created = await createRepo(null, user.login, {
          name: newRepoName.trim(),
          description: newRepoDesc || undefined,
          private: newRepoPrivate,
          auto_init: false,
          has_issues: true,
          has_wiki: true,
          has_projects: true,
        });
        ownerLogin = created.owner.login;
        repo = created.name;
        branch = created.default_branch || "main";
      } else {
        if (!targetRepo) throw new Error(t("editor.targetExisting"));
        const [o, r] = targetRepo.split("/");
        ownerLogin = o;
        repo = r;
        branch = createBranch ? normalizePath(branchInput).replace(/\//g, "-") : targetBranch || "main";
        fromBranch = targetBranch;
        createNewBranch = createBranch;
      }

      const isNewRepo = pushMode === "new";
      const toPush: { path: string; content: string; encoding: "utf8" | "base64" }[] = isNewRepo
        ? Object.values(files).map((file) => ({ path: file.path, content: file.content, encoding: file.encoding }))
        : Object.entries(staged).map(([path, file]) => ({ path, content: file.content, encoding: file.encoding }));

      if (!toPush.length) throw new Error(t("common.empty"));

      const upserts: CommitUpsert[] = toPush.map((file) => ({
        path: file.path,
        base64: file.encoding === "base64" ? file.content : utf8ToBase64(file.content),
      }));

      const result = await commitToTarget({
        owner: ownerLogin,
        repo,
        branch,
        createBranch: createNewBranch,
        fromBranch,
        message,
        upserts,
        deletes: isNewRepo ? [] : deleted,
      });

      toast.success(t("editor.pushed"), { description: `${ownerLogin}/${repo}@${branch} · ${result.sha.slice(0, 7)}` });
      setStaged({});
      setDeleted([]);
      setPushMessage("");
      setDialog(null);
      router.push(`/repo?o=${encodeURIComponent(ownerLogin)}&r=${encodeURIComponent(repo)}&ref=${encodeURIComponent(branch)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setPushing(false);
    }
  };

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
      <PageHeader
        title={t("editor.title")}
        subtitle={t("editor.projectSub")}
        icon={<FilePlus className="size-5" />}
        actions={
          <>
            <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5">
              <HardDrive className="size-3.5 text-muted" />
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-8 w-32 bg-transparent text-xs text-fg outline-none"
                dir="ltr"
              />
              {saving ? <span className="text-[10px] text-faint">…</span> : null}
            </div>
            <Button size="sm" variant="ghost" onClick={() => setDialog("newProject")} title={t("editor.newProject")}>
              <Trash2 className="size-3.5" />
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDialog("import")}>
              <Upload className="size-3.5" />
              {t("common.upload")}
            </Button>
            <Button size="sm" variant="secondary" onClick={downloadZip}>
              <Download className="size-3.5" />
              {t("common.downloadZip")}
            </Button>
            <Button size="sm" variant="primary" onClick={() => setDialog("push")} disabled={!Object.keys(files).length}>
              <CloudUpload className="size-3.5" />
              {t("editor.push")}
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface/60 px-4 py-3 text-[11px] text-muted">
        <span>
          {Object.keys(files).length} {t("common.files")}
        </span>
        <span>·</span>
        <span>{Math.round(totalSize / 1024)} KB</span>
        <span>·</span>
        <span>{t("editor.bigFileNote")}</span>
        {Object.keys(staged).length || deleted.length ? (
          <Badge tone="warn" className="ms-auto">
            {t("editor.unsaved")}: {Object.keys(staged).length + deleted.length}
          </Badge>
        ) : null}
      </div>

      {dragging ? (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-3xl border-2 border-dashed border-accent bg-accent/10 backdrop-blur-sm">
          <p className="rounded-2xl border border-line bg-surface px-5 py-3 text-sm font-semibold text-fg shadow-xl">{t("repo.dropHint")}</p>
        </div>
      ) : null}

      <EditorWorkspace
        entries={entries}
        loadFile={loadFile}
        staged={staged}
        deleted={deleted}
        onStage={stage}
        onUnstage={unstage}
        onStageDelete={removePath}
        onUnstageDelete={restorePath}
        onRenameRequest={(path) => {
          setDialog("rename");
          setDialogTarget(path);
          setPathInput(path);
        }}
        onDeleteRequest={removePath}
        onNewFileRequest={(dir) => {
          setDialog("newFile");
          setPathInput(dir ? `${dir}/` : "");
        }}
        onNewFolderRequest={(dir) => {
          setDialog("newFolder");
          setPathInput(dir ? `${dir}/` : "");
        }}
        onUploadRequest={() => setDialog("import")}
        initialPath={initialPath}
        emptyHint={t("editor.emptyProject")}
        loading={!loaded}
        footerNote={`${t("common.workspace")} · IndexedDB`}
      />

      {/* ------------------------------- dialogs ------------------------------- */}
      <Modal
        open={dialog === "newFile" || dialog === "newFolder" || dialog === "rename"}
        onClose={() => setDialog(null)}
        title={dialog === "newFile" ? t("common.newFile") : dialog === "newFolder" ? t("common.newFolder") : t("common.rename")}
        description={dialog === "newFolder" ? "A .gitkeep placeholder keeps the folder when it is pushed to GitHub." : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" onClick={submitPath} disabled={!pathInput.trim()}>
              {t("common.save")}
            </Button>
          </>
        }
      >
        <Field label={t("common.path")}>
          <Input value={pathInput} onChange={(event) => setPathInput(event.target.value)} dir="ltr" autoFocus placeholder="src/index.ts" />
        </Field>
      </Modal>

      <Modal open={dialog === "import"} onClose={() => setDialog(null)} title={t("editor.importTitle")} description={t("editor.bigFileNote")}>
        <div className="grid gap-3 sm:grid-cols-3">
          <button className="card card-hover flex flex-col items-center gap-2 p-5" onClick={() => fileInput.current?.click()}>
            <Upload className="size-5 text-accent" />
            <span className="text-xs font-semibold text-fg">{t("common.uploadFiles")}</span>
            <span className="text-center text-[11px] text-muted">{t("editor.importFiles")}</span>
          </button>
          <button className="card card-hover flex flex-col items-center gap-2 p-5" onClick={() => folderInput.current?.click()}>
            <FolderPlus className="size-5 text-accent" />
            <span className="text-xs font-semibold text-fg">{t("common.uploadFolder")}</span>
            <span className="text-center text-[11px] text-muted">{t("editor.importFolder")}</span>
          </button>
          <button className="card card-hover flex flex-col items-center gap-2 p-5" onClick={() => zipInput.current?.click()}>
            <span className="text-xl">🗜️</span>
            <span className="text-xs font-semibold text-fg">{t("common.uploadZip")}</span>
            <span className="text-center text-[11px] text-muted">{t("editor.importZip")}</span>
          </button>
        </div>
      </Modal>

      <Modal
        open={dialog === "push"}
        onClose={() => setDialog(null)}
        size="lg"
        title={t("editor.pushTitle")}
        description={t("editor.bigFileNote")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" onClick={push} loading={pushing} disabled={!token}>
              <CloudUpload className="size-4" />
              {t("editor.push")}
            </Button>
          </>
        }
      >
        {!token || !user ? (
          <div className="rounded-xl border border-warn/30 bg-warn/5 p-4 text-xs text-warn">{t("common.authRequired")}</div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setPushMode("new")}
                className={`card p-3 text-start ${pushMode === "new" ? "border-accent/60 bg-accent/10" : ""}`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-fg">
                  <Plus className="size-3.5 text-accent" />
                  {t("editor.targetNew")}
                </span>
                <span className="mt-1 block text-[11px] text-muted">{t("editor.targetNew")}</span>
              </button>
              <button
                onClick={() => setPushMode("existing")}
                className={`card p-3 text-start ${pushMode === "existing" ? "border-accent/60 bg-accent/10" : ""}`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-fg">
                  <GithubMark className="size-3.5 text-accent" />
                  {t("editor.targetExisting")}
                </span>
                <span className="mt-1 block text-[11px] text-muted">{t("editor.targetExisting")}</span>
              </button>
            </div>

            {pushMode === "new" ? (
              <div className="space-y-3">
                <Field label={t("common.repoName")}>
                  <Input value={newRepoName} onChange={(event) => setNewRepoName(event.target.value.replace(/\s+/g, "-"))} dir="ltr" />
                </Field>
                <Field label={t("common.repoDescription")}>
                  <Textarea value={newRepoDesc} onChange={(event) => setNewRepoDesc(event.target.value)} rows={2} />
                </Field>
                <Toggle checked={newRepoPrivate} onChange={setNewRepoPrivate} label={t("common.private")} />
                <p className="text-[11px] text-faint">
                  {Object.keys(files).length} {t("common.files")} → {user.login}/{newRepoName}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <Field label={t("common.repository")}>
                  <Select value={targetRepo} onChange={(event) => setTargetRepo(event.target.value)}>
                    <option value="">{t("common.selectRepo")}</option>
                    {(reposQuery.data ?? []).map((item) => (
                      <option key={item.id} value={item.full_name}>
                        {item.full_name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("common.branch")}>
                  <Select value={targetBranch} onChange={(event) => setTargetBranch(event.target.value)} disabled={createBranch}>
                    {branchOptions.length ? (
                      branchOptions.map((branch) => (
                        <option key={branch} value={branch}>
                          {branch}
                        </option>
                      ))
                    ) : (
                      <option value="main">main</option>
                    )}
                  </Select>
                </Field>
                <Toggle checked={createBranch} onChange={setCreateBranch} label={t("repo.newBranch")} />
                {createBranch ? (
                  <Input value={branchInput} onChange={(event) => setBranchInput(event.target.value)} placeholder="feature/my-change" dir="ltr" />
                ) : null}
                <p className="text-[11px] text-faint">
                  {Object.keys(staged).length} {t("common.changes")} → {targetRepo || "…"}@{createBranch ? branchInput || "…" : targetBranch}
                </p>
              </div>
            )}

            <Field label={t("common.commitMessage")}>
              <Input value={pushMessage} onChange={(event) => setPushMessage(event.target.value)} placeholder="Initial commit via Git Shit" />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={dialog === "newProject"}
        onClose={() => setDialog(null)}
        title={t("editor.newProject")}
        description={t("settings.clearWorkspace")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" onClick={newProject}>
              {t("common.confirm")}
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-muted">{t("editor.emptyProject")}</p>
      </Modal>

      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const list = event.target.files;
          void pickFiles(list, true).then(() => {
            if (fileInput.current) fileInput.current.value = "";
          });
        }}
      />
      <input
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const list = event.target.files;
          void pickFiles(list, true).then(() => {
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
          void pickZip(file).then(() => {
            if (zipInput.current) zipInput.current.value = "";
          });
        }}
      />
    </div>
  );
}

interface TreeEntry {
  path: string;
  type: "blob";
  size?: number;
}
