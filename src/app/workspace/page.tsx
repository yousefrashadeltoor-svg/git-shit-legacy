"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, Download, Plus, Rocket, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EditorShell, type DirtyDoc, type EditorEntry, type LoadedFile } from "@/components/EditorShell";
import { RepoPicker, type RepoSelection } from "@/components/RepoPicker";
import { Button, Field, Input, Modal, Select, Skeleton, Textarea } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { usePrefs } from "@/lib/prefs";
import { commitChanges, type CommitChange } from "@/lib/github";
import { buildZip, extractArchive } from "@/lib/archive";
import {
  deleteProject,
  listProjects,
  newProject,
  saveProject,
  type StoredProject,
} from "@/lib/idb";
import type { UploadFile } from "@/lib/upload";
import {
  base64ByteLength,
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
  textToBytes,
} from "@/lib/utils";

type WorkspaceFile = { content: string; binary: boolean; size: number };

function sizeOfFile(content: string, binary: boolean): number {
  return binary ? base64ByteLength(content) : textToBytes(content).length;
}

export default function WorkspacePage() {
  const { t } = useI18n();
  const { prefs } = usePrefs();
  const { token, refreshRepos } = useAuth();

  const [ready, setReady] = useState(false);
  const [projects, setProjects] = useState<StoredProject[]>([]);
  const [meta, setMeta] = useState<{ id: string; name: string; createdAt: number } | null>(null);
  const [files, setFiles] = useState<Map<string, WorkspaceFile>>(new Map());
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [pushOpen, setPushOpen] = useState(false);
  const [pushMessage, setPushMessage] = useState("");
  const [pushing, setPushing] = useState(false);
  const [selection, setSelection] = useState<RepoSelection>({ owner: "", repo: "", branch: "" });
  const [creating, setCreating] = useState(false);

  const metaRef = useRef(meta);
  metaRef.current = meta;
  const filesRef = useRef(files);
  filesRef.current = files;
  const importRef = useRef<HTMLInputElement | null>(null);

  const openProject = useCallback((project: StoredProject) => {
    const map = new Map<string, WorkspaceFile>();
    for (const file of project.files) {
      const binary = file.encoding === "base64";
      map.set(file.path, { content: file.content, binary, size: sizeOfFile(file.content, binary) });
    }
    const nextMeta = { id: project.id, name: project.name, createdAt: project.createdAt };
    metaRef.current = nextMeta;
    filesRef.current = map;
    setMeta(nextMeta);
    setFiles(map);
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        let list = await listProjects();
        if (list.length === 0) {
          const project = newProject(t("ed.projectName"));
          await saveProject(project);
          list = await listProjects();
        }
        setProjects(list);
        if (list.length > 0) openProject(list[0]);
      } catch (error) {
        toast.error(errorMessage(error));
      } finally {
        setReady(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = useCallback(async (map: Map<string, WorkspaceFile>, nameOverride?: string) => {
    const current = metaRef.current;
    if (!current) return;
    const name = nameOverride ?? current.name;
    const project: StoredProject = {
      id: current.id,
      name,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
      files: Array.from(map, ([path, file]) => ({
        path,
        content: file.content,
        encoding: file.binary ? "base64" : "utf8",
      })),
    };
    await saveProject(project);
    if (nameOverride) {
      metaRef.current = { ...current, name };
      setMeta(metaRef.current);
    }
    try {
      setProjects(await listProjects());
    } catch {
      /* ignore */
    }
  }, []);

  const applyLocal = useCallback(
    async (next: Map<string, WorkspaceFile>) => {
      filesRef.current = next;
      setFiles(next);
      await persist(next);
    },
    [persist],
  );

  /* --------------------------- shell callbacks --------------------------- */

  const entries = useMemo<EditorEntry[]>(
    () => Array.from(files, ([path, file]) => ({ path, size: file.size })),
    [files],
  );

  const loadFile = useCallback(async (path: string): Promise<LoadedFile> => {
    const file = filesRef.current.get(path);
    if (!file) throw new Error("Not found");
    return { content: file.content, binary: file.binary, size: file.size };
  }, []);

  const handleCreate = useCallback(
    async (path: string, isFolder: boolean) => {
      const next = new Map(filesRef.current);
      const target = isFolder ? `${path}/.gitkeep` : path;
      if (next.has(target)) throw new Error(t("ed.exists", { name: target }));
      next.set(target, { content: "", binary: false, size: 0 });
      await applyLocal(next);
      toast.success(t("ed.created", { name: target }), { id: "ws" });
    },
    [applyLocal, t],
  );

  const handleDelete = useCallback(
    async (path: string, _isFolder: boolean) => {
      const next = new Map(filesRef.current);
      for (const key of Array.from(next.keys())) {
        if (key === path || key.startsWith(`${path}/`)) next.delete(key);
      }
      await applyLocal(next);
      toast.success(t("repo.deleted"), { id: "ws" });
    },
    [applyLocal, t],
  );

  const handleRename = useCallback(
    async (from: string, to: string, _isFolder: boolean) => {
      const next = new Map<string, WorkspaceFile>();
      for (const [key, file] of filesRef.current) {
        if (key === from) next.set(to, file);
        else if (key.startsWith(`${from}/`)) next.set(to + key.slice(from.length), file);
        else next.set(key, file);
      }
      await applyLocal(next);
    },
    [applyLocal],
  );

  const handleSave = useCallback(
    async (dirty: DirtyDoc[]) => {
      const next = new Map(filesRef.current);
      for (const doc of dirty) {
        next.set(doc.path, {
          content: doc.content,
          binary: doc.binary,
          size: sizeOfFile(doc.content, doc.binary),
        });
      }
      await applyLocal(next);
      toast.success(t("ed.savedToast"), { id: "ws-save", duration: 1400 });
    },
    [applyLocal, t],
  );

  const handleUpload = useCallback(
    async (incoming: UploadFile[], _folder: string) => {
      const next = new Map(filesRef.current);
      let added = 0;
      for (const file of incoming) {
        if (file.size > 80 * 1024 * 1024) {
          toast.error(t("repo.tooLarge", { name: baseName(file.path) }));
          continue;
        }
        const binary = looksBinary(file.data);
        next.set(normalizePath(file.path), {
          content: binary ? bytesToBase64(file.data) : bytesToText(file.data),
          binary,
          size: file.size,
        });
        added += 1;
      }
      await applyLocal(next);
      toast.success(t("repo.uploaded", { n: added }));
    },
    [applyLocal, t],
  );

  const handleExtract = useCallback(
    async (path: string, targetFolder: string) => {
      const file = filesRef.current.get(path);
      if (!file) throw new Error(t("repo.archiveOnly"));
      const bytes = file.binary ? base64ToBytes(file.content) : textToBytes(file.content);
      let extracted;
      try {
        extracted = extractArchive(path, bytes);
      } catch {
        throw new Error(t("repo.archiveOnly"));
      }
      if (extracted.length === 0) throw new Error(t("repo.emptyFolder"));
      const next = new Map(filesRef.current);
      for (const entry of extracted) {
        const binary = looksBinary(entry.data);
        next.set(joinPath(targetFolder, entry.path), {
          content: binary ? bytesToBase64(entry.data) : bytesToText(entry.data),
          binary,
          size: entry.data.length,
        });
      }
      await applyLocal(next);
      toast.success(t("repo.extracted", { n: extracted.length }));
    },
    [applyLocal, t],
  );

  /* ------------------------------ actions ------------------------------ */

  const switchProject = (id: string) => {
    const project = projects.find((item) => item.id === id);
    if (project) openProject(project);
  };

  const createProject = async () => {
    setCreating(true);
    try {
      const project = newProject(newName.trim() || `${t("ed.projectName")} ${projects.length + 1}`);
      await saveProject(project);
      const list = await listProjects();
      setProjects(list);
      openProject(project);
      setNewOpen(false);
      setNewName("");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setCreating(false);
    }
  };

  const removeProject = async () => {
    const current = metaRef.current;
    if (!current) return;
    if (!window.confirm(t("ed.deleteProjectConfirm"))) return;
    await deleteProject(current.id);
    let list = await listProjects();
    if (list.length === 0) {
      const project = newProject(t("ed.projectName"));
      await saveProject(project);
      list = await listProjects();
    }
    setProjects(list);
    if (list.length > 0) openProject(list[0]);
  };

  const importArchive = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const extracted = extractArchive(file.name, bytes);
      if (extracted.length === 0) {
        toast.error(t("repo.emptyFolder"));
        return;
      }
      await handleUpload(
        extracted.map((entry) => ({ path: entry.path, data: entry.data, size: entry.data.length })),
        "",
      );
    } catch {
      toast.error(t("repo.archiveOnly"));
    }
  };

  const onImportPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = "";
    if (picked) await importArchive(picked);
  };

  const exportZip = () => {
    if (filesRef.current.size === 0) {
      toast.error(t("ed.pushEmpty"));
      return;
    }
    const entriesForZip = Array.from(filesRef.current, ([path, file]) => ({
      path,
      data: file.binary ? base64ToBytes(file.content) : textToBytes(file.content),
    }));
    const zip = buildZip(entriesForZip);
    downloadBlob(bytesToBlob(zip, "application/zip"), `${metaRef.current?.name ?? "project"}.zip`);
    toast.success(t("repo.zipReady"));
  };

  const pushToRepo = async () => {
    if (!token) return;
    if (!selection.owner || !selection.repo) {
      toast.error(t("ed.pickRepo"));
      return;
    }
    if (filesRef.current.size === 0) {
      toast.error(t("ed.pushEmpty"));
      return;
    }
    setPushing(true);
    toast.loading(t("ed.push"), { id: "ws-push" });
    const changes: CommitChange[] = Array.from(filesRef.current, ([path, file]) => ({
      path,
      content: file.binary ? base64ToBytes(file.content) : file.content,
    }));
    try {
      await commitChanges(token, {
        owner: selection.owner,
        repo: selection.repo,
        branch: selection.branch || "main",
        message: pushMessage.trim() || `${t("ed.pushTitle")}: ${metaRef.current?.name ?? "project"}`,
        changes,
        onProgress: (done, total) => {
          if (total > 3) toast.loading(`${t("ed.push")} ${done}/${total}`, { id: "ws-push" });
        },
      });
      toast.success(t("ed.pushSuccess", { repo: `${selection.owner}/${selection.repo}`, branch: selection.branch || "main" }), {
        id: "ws-push",
      });
      setPushOpen(false);
      void refreshRepos();
    } catch (error) {
      toast.error(t(errorMessage(error)), { id: "ws-push" });
    } finally {
      setPushing(false);
    }
  };

  if (!ready) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-[60vh] w-full rounded-3xl" />
      </div>
    );
  }

  return (
    <>
      <EditorShell
        key={meta?.id ?? "workspace"}
        title={meta?.name ?? t("ed.project")}
        subtitle={`${files.size} ${t("c.files")} · ${t("ed.projectHint")}`}
        sidebarHeader={
          <div className="space-y-2">
            <span className="label mb-0">{t("ed.projects")}</span>
            <Select value={meta?.id ?? ""} onChange={(event) => switchProject(event.target.value)}>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                className="flex-1"
                onClick={() => {
                  setNewName("");
                  setNewOpen(true);
                }}
              >
                <Plus size={14} /> {t("ed.newProject")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void removeProject()} title={t("ed.deleteProject")}>
                <Trash2 size={14} />
              </Button>
            </div>
          </div>
        }
        headerActions={
          <>
            <Button size="sm" variant="ghost" onClick={() => importRef.current?.click()} title={t("ed.importZip")}>
              <Archive size={15} />
            </Button>
            <Button size="sm" variant="ghost" onClick={exportZip} title={t("ed.exportZip")}>
              <Download size={15} />
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setPushOpen(true)}
              disabled={!token || files.size === 0}
              title={t("ed.push")}
            >
              <Rocket size={15} /> <span className="hidden sm:inline">{t("ed.push")}</span>
            </Button>
          </>
        }
        banner={
          !token ? (
            <div className="border-b border-amber-400/20 bg-amber-500/10 px-4 py-2 text-[0.76rem] text-amber-100">
              {t("ed.projectHint")}{" "}
              <Link href="/" className="font-bold underline">
                {t("home.start")}
              </Link>
            </div>
          ) : null
        }
        files={entries}
        loadFile={loadFile}
        onSave={handleSave}
        onCreateEntry={handleCreate}
        onDeleteEntry={handleDelete}
        onRenameEntry={handleRename}
        onUploadFiles={handleUpload}
        onExtractArchive={handleExtract}
        autoSave={prefs.autosave}
        saveLabel={t("ed.save")}
        emptyHint={t("ed.emptyProject")}
      />

      <input
        ref={importRef}
        type="file"
        accept=".zip,.tar,.gz,.tgz,.tar.gz"
        className="hidden"
        onChange={(event) => void onImportPick(event)}
      />

      <Modal
        open={newOpen}
        onClose={() => {
          if (!creating) setNewOpen(false);
        }}
        title={t("ed.newProject")}
        icon={<Plus size={18} />}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewOpen(false)} disabled={creating}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" onClick={() => void createProject()} loading={creating}>
              {t("c.create")}
            </Button>
          </>
        }
      >
        <Field label={t("ed.projectName")} required>
          <Input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder={t("ed.projectName")}
            autoFocus
            onKeyDown={(event) => {
              if (event.key === "Enter") void createProject();
            }}
          />
        </Field>
      </Modal>

      <Modal
        open={pushOpen}
        onClose={() => {
          if (!pushing) setPushOpen(false);
        }}
        title={t("ed.pushTitle")}
        description={t("ed.pushDesc")}
        icon={<Rocket size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPushOpen(false)} disabled={pushing}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" onClick={() => void pushToRepo()} loading={pushing}>
              <Rocket size={15} /> {t("ed.push")} ({files.size})
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <RepoPicker value={selection} onChange={setSelection} />
          <Field label={t("ed.pushCommit")}>
            <Textarea
              value={pushMessage}
              onChange={(event) => setPushMessage(event.target.value)}
              rows={2}
              placeholder={`${t("ed.pushTitle")}: ${meta?.name ?? ""}`}
            />
          </Field>
          <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[0.75rem] leading-relaxed text-slate-400">
            {t("ed.binaryIncluded")} · {files.size} {t("c.files")}
          </p>
        </div>
      </Modal>
    </>
  );
}
