"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Archive,
  BookMarked,
  ChevronRight,
  Clock,
  Code2,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GitFork,
  Globe,
  History,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Settings as SettingsIcon,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import {
  Avatar,
  Button,
  CopyButton,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  SignInGate,
  Skeleton,
  Textarea,
  Toggle,
} from "@/components/ui";
import { FilePreview } from "@/components/FilePreview";
import { RepoPicker, type RepoSelection } from "@/components/RepoPicker";
import { FileIcon, FolderGlyph } from "@/lib/fileicons";
import { languageLabel } from "@/lib/filetypes";
import { extractArchive } from "@/lib/archive";
import { filesFromDataTransfer, filesFromInput, shouldSkipUploadPath, type UploadFile } from "@/lib/upload";
import {
  bytesToBlob,
  baseName,
  cn,
  dirName,
  downloadBlob,
  errorMessage,
  formatBytes,
  formatDate,
  isValidRepoPath,
  joinPath,
  normalizePath,
  parseTopicInput,
  relTime,
} from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  commitChanges,
  createBranch,
  deleteBranch,
  deleteRepo,
  getBlobBytes,
  getReadme,
  getRefSha,
  getRepo,
  getTree,
  isStarred,
  listBranches,
  listCommits,
  replaceTopics,
  setStarred,
  updateRepo,
  type CommitChange,
  type GhBranch,
  type GhCommitListItem,
  type GhEntry,
  type GhRepo,
} from "@/lib/github";
import { pushRecentRepo } from "@/lib/recent";

type RepoDialog = "add" | "newFile" | "newFolder" | "upload" | "extract" | "rename" | "delete" | "newBranch" | "deleteBranch" | null;

type DisplayEntry = { name: string; path: string; isFolder: boolean; size?: number; sha?: string };

function RepoView() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const { token, loading: authLoading } = useAuth();

  const queryOwner = params.get("owner") ?? "";
  const queryName = params.get("name") ?? "";
  const queryBranch = params.get("branch") ?? "";

  const [selection, setSelection] = useState<RepoSelection>({ owner: queryOwner, repo: queryName, branch: queryBranch });
  const { owner, repo, branch } = selection;
  const [info, setInfo] = useState<GhRepo | null>(null);
  const [branches, setBranches] = useState<GhBranch[]>([]);
  const [tree, setTree] = useState<GhEntry[]>([]);
  const [readme, setReadme] = useState<{ text: string; path: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"code" | "commits" | "branches" | "settings">("code");
  const [currentPath, setCurrentPath] = useState("");
  const [preview, setPreview] = useState<GhEntry | null>(null);
  const [commits, setCommits] = useState<GhCommitListItem[] | null>(null);
  const [loadingCommits, setLoadingCommits] = useState(false);
  const [starred, setStarredState] = useState(false);
  const [starBusy, setStarBusy] = useState(false);

  const [dialog, setDialog] = useState<RepoDialog>(null);
  const [opBusy, setOpBusy] = useState(false);
  const [pathInput, setPathInput] = useState("");
  const [messageInput, setMessageInput] = useState("");
  const [renameSource, setRenameSource] = useState<{ path: string; isFolder: boolean } | null>(null);
  const [deleteSource, setDeleteSource] = useState<{ path: string; isFolder: boolean } | null>(null);
  const [extractSource, setExtractSource] = useState("");
  const [extractTarget, setExtractTarget] = useState("");
  const [uploads, setUploads] = useState<UploadFile[]>([]);
  const [uploadFolder, setUploadFolder] = useState("");
  const [dragging, setDragging] = useState(false);
  const [branchName, setBranchName] = useState("");
  const [branchFrom, setBranchFrom] = useState("");

  const [descInput, setDescInput] = useState("");
  const [homepageInput, setHomepageInput] = useState("");
  const [topicsInput, setTopicsInput] = useState("");
  const [isPrivateInput, setIsPrivateInput] = useState(false);
  const [issuesInput, setIssuesInput] = useState(true);
  const [wikiInput, setWikiInput] = useState(true);
  const [projectsInput, setProjectsInput] = useState(true);
  const [discussionsInput, setDiscussionsInput] = useState(false);
  const [archivedInput, setArchivedInput] = useState(false);
  const [defaultBranchInput, setDefaultBranchInput] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);

  const uploadFilesRef = useRef<HTMLInputElement | null>(null);
  const uploadFolderRef = useRef<HTMLInputElement | null>(null);

  /* ------------------------- deep-link sync ------------------------- */
  useEffect(() => {
    setSelection((previous) => {
      if (previous.owner === queryOwner && previous.repo === queryName && (previous.branch || "") === queryBranch) return previous;
      return { owner: queryOwner, repo: queryName, branch: queryBranch };
    });
    setCurrentPath("");
    setPreview(null);
    setTab("code");
  }, [queryOwner, queryName, queryBranch]);

  /* --------------------------- load repo --------------------------- */
  const loadRepo = useCallback(
    async (wantedBranch?: string) => {
      if (!token || !owner || !repo) return;
      setLoading(true);
      setError(null);
      try {
        const infoData = await getRepo(token, owner, repo);
        setInfo(infoData);
        setDescInput(infoData.description ?? "");
        setHomepageInput(infoData.homepage ?? "");
        setTopicsInput((infoData.topics ?? []).join(", "));
        setIsPrivateInput(infoData.private);
        setIssuesInput(infoData.has_issues ?? true);
        setWikiInput(infoData.has_wiki ?? true);
        setProjectsInput(infoData.has_projects ?? true);
        setDiscussionsInput(infoData.has_discussions ?? false);
        setArchivedInput(infoData.archived ?? false);
        setDefaultBranchInput(infoData.default_branch);

        const branchList = await listBranches(token, owner, repo);
        setBranches(branchList);
        const target = wantedBranch || branch || infoData.default_branch;
        if (!branchList.some((item) => item.name === target)) {
          if (branchList.length > 0) setSelection((previous) => ({ ...previous, branch: infoData.default_branch }));
        }

        const sha = await getRefSha(token, owner, repo, target);
        if (sha) {
          const treeData = await getTree(token, owner, repo, sha);
          setTree(treeData.tree.filter((entry) => entry.type === "blob"));
        } else {
          setTree([]);
        }

        try {
          setReadme(await getReadme(token, owner, repo, target));
        } catch {
          setReadme(null);
        }
        pushRecentRepo({ owner, repo, branch: target });
      } catch (err) {
        setError(errorMessage(err));
        setInfo(null);
        setTree([]);
        setBranches([]);
      } finally {
        setLoading(false);
      }
    },
    [token, owner, repo, branch],
  );

  useEffect(() => {
    if (token && owner && repo) void loadRepo(branch || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, owner, repo, branch]);

  useEffect(() => {
    if (!token || !owner || !repo) return;
    let cancelled = false;
    isStarred(token, owner, repo)
      .then((value) => {
        if (!cancelled) setStarredState(value);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token, owner, repo]);

  useEffect(() => {
    if (tab !== "commits" || !token || !owner || !repo) return;
    let cancelled = false;
    setLoadingCommits(true);
    listCommits(token, owner, repo, { sha: branch || undefined, perPage: 30 })
      .then((list) => {
        if (!cancelled) setCommits(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setCommits([]);
          toast.error(t(errorMessage(err)));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCommits(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, token, owner, repo, branch, t]);

  /* --------------------------- derived data --------------------------- */
  const entries: DisplayEntry[] = useMemo(() => {
    const prefix = currentPath ? `${currentPath}/` : "";
    const out: DisplayEntry[] = [];
    const folders = new Set<string>();
    for (const entry of tree) {
      if (!entry.path.startsWith(prefix)) continue;
      const rest = entry.path.slice(prefix.length);
      if (!rest) continue;
      const slash = rest.indexOf("/");
      if (slash === -1) {
        out.push({ name: rest, path: entry.path, isFolder: false, size: entry.size, sha: entry.sha });
      } else {
        const folderPath = prefix + rest.slice(0, slash);
        if (!folders.has(folderPath)) {
          folders.add(folderPath);
          out.push({ name: rest.slice(0, slash), path: folderPath, isFolder: true });
        }
      }
    }
    out.sort((a, b) => {
      if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    });
    return out;
  }, [tree, currentPath]);

  const archivePaths = useMemo(
    () => tree.map((entry) => entry.path).filter((path) => /\.(zip|tar|tar\.gz|tgz)$/i.test(path)),
    [tree],
  );

  const isArchiveRepo = info?.archived ?? false;

  /* ---------------------------- operations ---------------------------- */
  const closeDialog = () => {
    if (opBusy) return;
    setDialog(null);
    setOpBusy(false);
  };

  const commit = async (changes: CommitChange[], message: string, label: string): Promise<boolean> => {
    if (!token || !owner || !repo) return false;
    const toastId = "repo-commit";
    toast.loading(label, { id: toastId });
    try {
      await commitChanges(token, {
        owner,
        repo,
        branch: branch || info?.default_branch || "main",
        message,
        changes,
        defaultBranch: info?.default_branch,
        onProgress: (done, total) => {
          if (total > 3) toast.loading(`${label} ${done}/${total}`, { id: toastId });
        },
      });
      toast.success(t("repo.commitSuccess", { branch: branch || info?.default_branch || "main" }), { id: toastId });
      return true;
    } catch (err) {
      toast.error(t(errorMessage(err)), { id: toastId });
      return false;
    }
  };

  const afterCommit = async () => {
    await loadRepo(branch || undefined);
  };

  const openEntry = (entry: DisplayEntry) => {
    if (entry.isFolder) {
      setCurrentPath(entry.path);
      return;
    }
    const found = tree.find((item) => item.path === entry.path);
    if (found) setPreview(found);
  };

  const submitNewFile = async () => {
    const clean = normalizePath(pathInput);
    if (!isValidRepoPath(clean)) {
      toast.error(t(clean ? "ed.invalidPath" : "ed.pathRequired"));
      return;
    }
    if (tree.some((entry) => entry.path === clean)) {
      toast.error(t("ed.exists", { name: clean }));
      return;
    }
    setOpBusy(true);
    const ok = await commit([{ path: clean, content: "" }], messageInput.trim() || t("repo.newFileCommit", { path: clean }), t("repo.committing"));
    setOpBusy(false);
    if (ok) {
      closeDialog();
      await afterCommit();
    }
  };

  const submitNewFolder = async () => {
    const clean = normalizePath(pathInput);
    if (!isValidRepoPath(clean)) {
      toast.error(t(clean ? "ed.invalidPath" : "ed.pathRequired"));
      return;
    }
    setOpBusy(true);
    const ok = await commit(
      [{ path: `${clean}/.gitkeep`, content: "" }],
      messageInput.trim() || t("repo.newFolderCommit", { path: clean }),
      t("repo.committing"),
    );
    setOpBusy(false);
    if (ok) {
      closeDialog();
      await afterCommit();
    }
  };

  const submitRename = async () => {
    if (!renameSource) return;
    const clean = normalizePath(pathInput);
    if (!isValidRepoPath(clean)) {
      toast.error(t(clean ? "ed.invalidPath" : "ed.pathRequired"));
      return;
    }
    if (clean === renameSource.path) {
      closeDialog();
      return;
    }
    if (tree.some((entry) => entry.path === clean)) {
      toast.error(t("ed.exists", { name: clean }));
      return;
    }
    if (renameSource.isFolder && (clean === renameSource.path || clean.startsWith(`${renameSource.path}/`))) {
      toast.error(t("ed.invalidPath"));
      return;
    }
    let changes: CommitChange[] = [];
    if (renameSource.isFolder) {
      const prefix = `${renameSource.path}/`;
      changes = tree
        .filter((entry) => entry.path.startsWith(prefix))
        .flatMap((entry) => [
          { path: clean + entry.path.slice(renameSource.path.length), sha: entry.sha } as CommitChange,
          { path: entry.path, delete: true } as CommitChange,
        ]);
    } else {
      const entry = tree.find((item) => item.path === renameSource.path);
      if (!entry) {
        toast.error(t("repo.notFound"));
        return;
      }
      changes = [
        { path: clean, sha: entry.sha },
        { path: renameSource.path, delete: true },
      ];
    }
    setOpBusy(true);
    const ok = await commit(changes, messageInput.trim() || `${t("c.rename")} ${renameSource.path} → ${clean}`, t("repo.committing"));
    setOpBusy(false);
    if (ok) {
      closeDialog();
      await afterCommit();
    }
  };

  const submitDelete = async () => {
    if (!deleteSource) return;
    const changes: CommitChange[] = deleteSource.isFolder
      ? tree.filter((entry) => entry.path.startsWith(`${deleteSource.path}/`)).map((entry) => ({ path: entry.path, delete: true }))
      : [{ path: deleteSource.path, delete: true }];
    if (changes.length === 0) {
      toast.error(t("repo.noChanges"));
      return;
    }
    setOpBusy(true);
    const ok = await commit(changes, messageInput.trim() || `Delete ${deleteSource.path}`, t("repo.committing"));
    setOpBusy(false);
    if (ok) {
      closeDialog();
      await afterCommit();
    }
  };

  const submitUpload = async () => {
    if (uploads.length === 0) return;
    const prefix = normalizePath(uploadFolder);
    const tooBig = uploads.find((file) => file.size > 100 * 1024 * 1024);
    if (tooBig) {
      toast.error(t("repo.tooLarge", { name: baseName(tooBig.path) }));
      return;
    }
    const changes: CommitChange[] = uploads.map((file) => ({
      path: joinPath(prefix, normalizePath(file.path)),
      content: file.data,
    }));
    setOpBusy(true);
    const ok = await commit(
      changes,
      messageInput.trim() || t("repo.uploadCommit", { n: changes.length }),
      t("repo.uploading"),
    );
    setOpBusy(false);
    if (ok) {
      toast.success(t("repo.uploaded", { n: changes.length }));
      setUploads([]);
      closeDialog();
      await afterCommit();
    }
  };

  const submitExtract = async () => {
    if (!token || !owner || !repo) return;
    const entry = tree.find((item) => item.path === normalizePath(extractSource));
    if (!entry) {
      toast.error(t("repo.archiveOnly"));
      return;
    }
    setOpBusy(true);
    toast.loading(t("repo.extracting"), { id: "repo-extract" });
    try {
      const bytes = await getBlobBytes(token, owner, repo, entry.sha);
      const extracted = extractArchive(entry.path, bytes);
      if (extracted.length === 0) {
        toast.error(t("repo.emptyFolder"), { id: "repo-extract" });
        return;
      }
      const prefix = normalizePath(extractTarget);
      const changes: CommitChange[] = extracted.map((item) => ({
        path: joinPath(prefix, item.path),
        content: item.data,
      }));
      setOpBusy(false);
      const ok = await commit(changes, `${t("repo.extract")}: ${baseName(entry.path)}`, t("repo.extracting"));
      toast.dismiss("repo-extract");
      if (ok) {
        toast.success(t("repo.extracted", { n: extracted.length }));
        closeDialog();
        await afterCommit();
      }
    } catch (err) {
      setOpBusy(false);
      toast.error(t(err instanceof Error && err.message === "unsupported-archive" ? "repo.archiveOnly" : errorMessage(err)), {
        id: "repo-extract",
      });
    }
  };

  const submitNewBranch = async () => {
    if (!token || !owner || !repo) return;
    const clean = branchName.trim();
    if (!clean) {
      toast.error(t("ed.pathRequired"));
      return;
    }
    setOpBusy(true);
    try {
      await createBranch(token, owner, repo, clean, branchFrom || branch || info?.default_branch || "main");
      toast.success(t("repo.branchCreated"));
      setBranches(await listBranches(token, owner, repo));
      setSelection((previous) => ({ ...previous, branch: clean }));
      closeDialog();
    } catch (err) {
      toast.error(t(errorMessage(err)));
    } finally {
      setOpBusy(false);
    }
  };

  const submitDeleteBranch = async () => {
    if (!token || !owner || !repo) return;
    const target = branchFrom;
    if (!target) return;
    setOpBusy(true);
    try {
      await deleteBranch(token, owner, repo, target);
      toast.success(t("repo.branchDeleted"));
      const list = await listBranches(token, owner, repo);
      setBranches(list);
      if (branch === target) {
        setSelection((previous) => ({ ...previous, branch: info?.default_branch ?? list[0]?.name ?? "" }));
      }
      closeDialog();
    } catch (err) {
      toast.error(t(errorMessage(err)));
    } finally {
      setOpBusy(false);
    }
  };

  const saveSettings = async () => {
    if (!token || !owner || !repo) return;
    setSettingsBusy(true);
    try {
      const updated = await updateRepo(token, owner, repo, {
        description: descInput.trim() || null,
        homepage: homepageInput.trim() || null,
        private: isPrivateInput,
        has_issues: issuesInput,
        has_wiki: wikiInput,
        has_projects: projectsInput,
        has_discussions: discussionsInput,
        archived: archivedInput,
        default_branch: defaultBranchInput || undefined,
      });
      const topics = parseTopicInput(topicsInput);
      try {
        await replaceTopics(token, owner, repo, topics);
      } catch {
        /* topics may need extra permission */
      }
      setInfo(updated);
      toast.success(t("repo.saved"));
      await loadRepo(branch || undefined);
    } catch (err) {
      toast.error(t(errorMessage(err)));
    } finally {
      setSettingsBusy(false);
    }
  };

  const deleteRepository = async () => {
    if (!token || !owner || !repo) return;
    if (!window.confirm(t("repos.deleteWarn", { name: `${owner}/${repo}` }))) return;
    setSettingsBusy(true);
    try {
      await deleteRepo(token, owner, repo);
      toast.success(t("repos.deleted"));
      router.push("/repos");
    } catch (err) {
      toast.error(t(errorMessage(err)));
      setSettingsBusy(false);
    }
  };

  const toggleStar = async () => {
    if (!token || !owner || !repo) return;
    setStarBusy(true);
    try {
      await setStarred(token, owner, repo, !starred);
      setStarredState(!starred);
      toast.success(t(!starred ? "repos.starred" : "repos.unstarred"));
    } catch (err) {
      toast.error(t(errorMessage(err)));
    } finally {
      setStarBusy(false);
    }
  };

  const downloadEntry = async (entry: GhEntry) => {
    if (!token || !owner || !repo) return;
    try {
      const bytes = await getBlobBytes(token, owner, repo, entry.sha);
      downloadBlob(bytesToBlob(bytes), baseName(entry.path));
    } catch (err) {
      toast.error(t(errorMessage(err)));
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

  const onDropUploads = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    try {
      addUploads(await filesFromDataTransfer(event.dataTransfer));
    } catch {
      /* ignore */
    }
  };

  /* ------------------------------ render ------------------------------ */
  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-28 w-full rounded-3xl" />
        <Skeleton className="h-64 w-full rounded-3xl" />
      </div>
    );
  }
  if (!token) return <SignInGate />;

  if (!owner || !repo) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={t("repos.title")} subtitle={t("repo.pick")} icon={<BookMarked size={22} />} />
        <div className="card space-y-4 p-5">
          <RepoPicker value={selection} onChange={(next) => setSelection(next)} />
          <p className="text-[0.82rem] text-slate-400">{t("repo.pick")}</p>
          <Link href="/repos" className="btn btn-primary">
            {t("repos.open")}
          </Link>
        </div>
      </div>
    );
  }

  const readmeContent = readme?.text ?? "";
  const previewLink = (entry: GhEntry) =>
    `/code?owner=${encodeURIComponent(owner)}&name=${encodeURIComponent(repo)}&branch=${encodeURIComponent(branch || info?.default_branch || "main")}&file=${encodeURIComponent(entry.path)}`;

  return (
    <div className="mx-auto max-w-6xl">
      {/* header */}
      <section className="card relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -end-16 -top-20 h-56 w-56 rounded-full bg-violet-600/25 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-cyan-400/15 ring-1 ring-white/10">
              <BookMarked size={22} className="text-violet-100" />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-extrabold text-white sm:text-2xl" dir="ltr">
                <span className="text-slate-400">{owner}/</span>
                {repo}
              </h1>
              <p className="mt-1 max-w-2xl text-[0.84rem] leading-relaxed text-slate-300">{info?.description || "—"}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className={`chip ${info?.private ? "chip-amber" : "chip-emerald"}`}>
                  {info?.private ? <Lock size={11} /> : <Globe size={11} />}
                  {info?.private ? t("c.private") : t("c.public")}
                </span>
                {info?.archived ? <span className="chip chip-rose">{t("repo.archived")}</span> : null}
                {info?.topics?.slice(0, 6).map((topic) => (
                  <span key={topic} className="chip chip-violet">
                    #{topic}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant={starred ? "primary" : "default"} onClick={() => void toggleStar()} loading={starBusy}>
                <Star size={14} /> {starred ? t("repos.unstar") : t("repos.star")}
                {info ? <span className="opacity-80">{info.stargazers_count}</span> : null}
              </Button>
              <Link href={previewLink({ path: "", sha: "" } as GhEntry)} className="btn btn-sm btn-primary">
                <Code2 size={14} /> {t("repo.openInRepoEditor")}
              </Link>
              <a
                href={info?.html_url ?? `https://github.com/${owner}/${repo}`}
                target="_blank"
                rel="noreferrer noopener"
                className="btn btn-sm btn-ghost"
                title={t("repo.viewOnGithub")}
              >
                <ExternalLink size={14} />
              </a>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.78rem] text-slate-400">
            <span className="flex items-center gap-1.5">
              <Star size={13} /> {info?.stargazers_count ?? 0} {t("repo.stars")}
            </span>
            <span className="flex items-center gap-1.5">
              <GitFork size={13} /> {info?.forks_count ?? 0} {t("repo.forks")}
            </span>
            <span className="flex items-center gap-1.5">
              <Eye size={13} /> {info?.watchers_count ?? 0} {t("repo.watchers")}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock size={13} /> {info ? relTime(info.pushed_at ?? info.updated_at, t) : "—"}
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck size={13} /> {info?.default_branch}
            </span>
          </div>

          <div className="mt-4 border-t border-white/[0.07] pt-4">
            <RepoPicker value={selection} onChange={(next) => setSelection(next)} />
          </div>
        </div>
      </section>

      {/* tabs */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-b border-white/[0.07] pb-2">
        {(
          [
            { id: "code", label: t("repo.code"), Icon: Code2 },
            { id: "commits", label: t("repo.commits"), Icon: History },
            { id: "branches", label: t("repo.branches"), Icon: GitBranch },
            { id: "settings", label: t("repo.settings"), Icon: SettingsIcon },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "flex items-center gap-2 rounded-xl px-3.5 py-2 text-[0.82rem] font-semibold transition",
              tab === id ? "bg-violet-500/20 text-white ring-1 ring-violet-400/40" : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200",
            )}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
        <div className="ms-auto flex items-center gap-2">
          {branch && tab === "code" ? (
            <Select
              value={branch}
              onChange={(event) => {
                setSelection((previous) => ({ ...previous, branch: event.target.value }));
                setCurrentPath("");
                setPreview(null);
                setCommits(null);
              }}
              className="w-auto py-1.5 text-[0.78rem]"
              aria-label={t("repo.switchBranch")}
            >
              {(branches.length > 0 ? branches : [{ name: branch, commit: { sha: "", url: "" } }]).map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => void loadRepo(branch || undefined)} loading={loading} title={t("c.refresh")}>
            <RefreshCw size={15} />
          </Button>
        </div>
      </div>

      {error ? (
        <div className="card mt-5 p-8 text-center">
          <p className="text-sm font-bold text-rose-300">{t("repo.notFound")}</p>
          <p className="mt-1 text-[0.78rem] text-slate-400">{t(error)}</p>
          <Button size="sm" className="mt-3" onClick={() => void loadRepo(branch || undefined)}>
            <RefreshCw size={14} /> {t("c.retry")}
          </Button>
        </div>
      ) : null}

      {tab === "code" && !error ? (
        <div className="mt-4 space-y-4">
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
              <nav className="flex min-w-0 flex-wrap items-center gap-1 text-[0.8rem]">
                <button
                  type="button"
                  onClick={() => setCurrentPath("")}
                  className="rounded-lg px-2 py-1 font-mono font-bold text-violet-200 hover:bg-white/[0.06]"
                  dir="ltr"
                >
                  {repo}
                </button>
                {currentPath
                  ? currentPath.split("/").map((part, index, list) => {
                      const target = list.slice(0, index + 1).join("/");
                      return (
                        <span key={target} className="flex items-center gap-1">
                          <ChevronRight size={13} className="text-slate-600" />
                          <button
                            type="button"
                            onClick={() => setCurrentPath(target)}
                            className="rounded-lg px-2 py-1 font-mono text-slate-300 hover:bg-white/[0.06] hover:text-white"
                            dir="ltr"
                          >
                            {part}
                          </button>
                        </span>
                      );
                    })
                  : null}
              </nav>
              <div className="ms-auto flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="primary" onClick={() => { setDialog("add"); setMessageInput(""); }} disabled={isArchiveRepo}>
                  <Plus size={14} /> {t("repo.addFile")}
                </Button>
                <CopyButton value={`https://github.com/${owner}/${repo}`} label={t("c.copy")} />
              </div>
            </div>

            {loading && tree.length === 0 ? (
              <div className="space-y-2 p-4">
                {[0, 1, 2, 3, 4].map((index) => (
                  <Skeleton key={index} className="h-8 w-full" />
                ))}
              </div>
            ) : entries.length === 0 ? (
              <EmptyState
                icon={<FolderOpen size={24} />}
                title={tree.length === 0 ? t("repo.emptyRepo") : t("repo.emptyFolder")}
                description={tree.length === 0 ? t("home.uploadDesc") : undefined}
                action={
                  !isArchiveRepo ? (
                    <Button size="sm" variant="primary" onClick={() => { setDialog("add"); setMessageInput(""); }}>
                      <Plus size={14} /> {t("repo.addFile")}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {currentPath ? (
                  <li>
                    <button
                      type="button"
                      onClick={() => setCurrentPath(dirName(currentPath))}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-[0.82rem] text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
                    >
                      <FolderOpen size={15} /> .. <span className="text-slate-500">({t("repo.parent")})</span>
                    </button>
                  </li>
                ) : null}
                {entries.map((entry) => (
                  <li key={entry.path} className="group flex items-center gap-2 px-3 py-2 text-[0.84rem] transition hover:bg-white/[0.04] sm:px-4">
                    <button
                      type="button"
                      onClick={() => openEntry(entry)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 py-0.5 text-start"
                    >
                      {entry.isFolder ? <FolderGlyph size={16} /> : <FileIcon name={entry.path} size={16} />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-slate-100">{entry.name}</span>
                      </span>
                      <span className="hidden shrink-0 text-[0.72rem] text-slate-500 sm:block">
                        {entry.isFolder ? t("c.folder") : formatBytes(entry.size)}
                      </span>
                      {entry.sha ? (
                        <span className="hidden shrink-0 font-mono text-[0.7rem] text-slate-600 lg:block" dir="ltr">
                          {entry.sha.slice(0, 7)}
                        </span>
                      ) : null}
                    </button>

                    <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 max-lg:opacity-70">
                      {!entry.isFolder ? (
                        <>
                          <button
                            type="button"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                            title={t("c.preview")}
                            onClick={() => openEntry(entry)}
                          >
                            <Eye size={14} />
                          </button>
                          <Link
                            href={previewLink({ path: entry.path, sha: entry.sha ?? "" } as GhEntry)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                            title={t("repo.openInEditor")}
                          >
                            <Pencil size={14} />
                          </Link>
                        </>
                      ) : null}
                      {!isArchiveRepo ? (
                        <>
                          <button
                            type="button"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                            title={t("c.rename")}
                            onClick={() => {
                              setRenameSource({ path: entry.path, isFolder: entry.isFolder });
                              setPathInput(entry.path);
                              setMessageInput("");
                              setDialog("rename");
                            }}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-200"
                            title={t("c.delete")}
                            onClick={() => {
                              setDeleteSource({ path: entry.path, isFolder: entry.isFolder });
                              setMessageInput("");
                              setDialog("delete");
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {readme && currentPath === "" ? (
            <section className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-white/[0.07] bg-white/[0.02] px-4 py-2.5 text-[0.82rem] font-bold text-slate-200">
                <FileIcon name={readme.path} size={15} /> {readme.path}
              </div>
              <div className="p-4 sm:p-5">
                <FilePreview path={readme.path} bytes={new TextEncoder().encode(readmeContent)} />
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === "commits" && !error ? (
        <div className="card mt-4 overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.02] px-4 py-2.5 text-[0.82rem] font-bold text-slate-200">
            <span className="flex items-center gap-2">
              <History size={15} /> {t("repo.commits")} · {branch}
            </span>
            <span className="text-[0.72rem] font-medium text-slate-500">{commits?.length ?? 0}</span>
          </div>
          {loadingCommits && !commits ? (
            <div className="space-y-3 p-4">
              {[0, 1, 2, 3].map((index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : !commits || commits.length === 0 ? (
            <EmptyState icon={<History size={24} />} title={t("repo.noCommits")} />
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {commits.map((item) => (
                <li key={item.sha} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <Avatar src={item.author?.avatar_url} name={item.author?.login ?? item.commit.author?.name} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.86rem] font-semibold text-slate-100">{item.commit.message.split("\n")[0]}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[0.72rem] text-slate-500">
                      <span>{item.author?.login ?? item.commit.author?.name ?? "—"}</span>
                      <span>·</span>
                      <span>{formatDate(item.commit.author?.date, lang)}</span>
                      <button
                        type="button"
                        className="font-mono text-sky-300 hover:text-sky-200"
                        dir="ltr"
                        onClick={() => {
                          void navigator.clipboard?.writeText(item.sha).catch(() => undefined);
                          toast.success(t("c.copied"));
                        }}
                      >
                        {item.sha.slice(0, 7)}
                      </button>
                    </p>
                  </div>
                  <a href={item.html_url} target="_blank" rel="noreferrer noopener" className="btn btn-sm btn-ghost">
                    <ExternalLink size={14} />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {tab === "branches" && !error ? (
        <div className="mt-4 space-y-4">
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setBranchName("");
                setBranchFrom(branch || info?.default_branch || "main");
                setDialog("newBranch");
              }}
            >
              <GitBranch size={14} /> {t("repo.newBranch")}
            </Button>
          </div>
          <div className="card overflow-hidden">
            {branches.length === 0 ? (
              <EmptyState icon={<GitBranch size={24} />} title={t("repo.noCommits")} />
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {branches.map((item) => (
                  <li key={item.name} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <GitBranch size={15} className="text-violet-300" />
                    <button
                      type="button"
                      onClick={() => {
                        setSelection((previous) => ({ ...previous, branch: item.name }));
                        setTab("code");
                        setCurrentPath("");
                      }}
                      className="min-w-0 flex-1 truncate text-start font-mono text-[0.84rem] text-slate-100 hover:text-violet-200"
                      dir="ltr"
                    >
                      {item.name}
                    </button>
                    {item.name === info?.default_branch ? <span className="chip chip-emerald">{t("repo.default")}</span> : null}
                    {branch === item.name ? <span className="chip chip-violet">{t("ed.linked")}</span> : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-300 hover:bg-rose-500/15"
                      onClick={() => {
                        setBranchFrom(item.name);
                        setDialog("deleteBranch");
                      }}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {tab === "settings" && !error ? (
        <div className="mt-4 space-y-4">
          <section className="card space-y-4 p-5">
            <Field label={t("new.description")}>
              <Textarea value={descInput} onChange={(event) => setDescInput(event.target.value)} rows={2} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("new.homepage")}>
                <Input value={homepageInput} onChange={(event) => setHomepageInput(event.target.value)} dir="ltr" placeholder="https://example.com" />
              </Field>
              <Field label={t("new.topics")} hint={t("new.topicsHint")}>
                <Input value={topicsInput} onChange={(event) => setTopicsInput(event.target.value)} dir="ltr" />
              </Field>
            </div>

            <div>
              <span className="label">{t("new.visibility")}</span>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setIsPrivateInput(false)}
                  className={cn(
                    "rounded-2xl border p-3 text-start text-[0.84rem] font-semibold transition",
                    !isPrivateInput ? "border-violet-400/50 bg-violet-500/10 text-white" : "border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]",
                  )}
                >
                  🌐 {t("c.public")}
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivateInput(true)}
                  className={cn(
                    "rounded-2xl border p-3 text-start text-[0.84rem] font-semibold transition",
                    isPrivateInput ? "border-amber-400/50 bg-amber-500/10 text-white" : "border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]",
                  )}
                >
                  <Lock size={13} className="inline" /> {t("c.private")}
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("new.defaultBranch")}>
                <Select value={defaultBranchInput} onChange={(event) => setDefaultBranchInput(event.target.value)}>
                  {(branches.length > 0 ? branches : [{ name: defaultBranchInput || "main", commit: { sha: "", url: "" } }]).map((item) => (
                    <option key={item.name} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="panel grid gap-2 p-3">
                {[
                  { label: t("repo.hasIssues"), value: issuesInput, set: setIssuesInput },
                  { label: t("repo.hasWiki"), value: wikiInput, set: setWikiInput },
                  { label: t("repo.hasProjects"), value: projectsInput, set: setProjectsInput },
                  { label: t("repo.hasDiscussions"), value: discussionsInput, set: setDiscussionsInput },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3">
                    <span className="text-[0.8rem] text-slate-200">{item.label}</span>
                    <Toggle checked={item.value} onChange={item.set} label={item.label} />
                  </div>
                ))}
              </div>
            </div>

            <div className="panel flex items-center justify-between gap-3 p-3">
              <span className="text-[0.82rem] text-slate-200">{t("repo.archive")}</span>
              <Toggle checked={archivedInput} onChange={setArchivedInput} label={t("repo.archive")} />
            </div>

            <div className="flex justify-end">
              <Button variant="primary" onClick={() => void saveSettings()} loading={settingsBusy}>
                {t("c.save")}
              </Button>
            </div>
          </section>

          <section className="card border-rose-500/20 p-5">
            <h3 className="text-[0.9rem] font-bold text-rose-200">{t("repo.danger")}</h3>
            <p className="mt-1 text-[0.78rem] text-slate-400">{t("repos.deleteWarn", { name: `${owner}/${repo}` })}</p>
            <Button variant="danger" className="mt-3" onClick={() => void deleteRepository()} loading={settingsBusy}>
              <Trash2 size={15} /> {t("repos.delete")}
            </Button>
          </section>
        </div>
      ) : null}

      {/* ------------------------- preview modal ------------------------- */}
      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title={
          preview ? (
            <span className="flex items-center gap-2" dir="ltr">
              <FileIcon name={preview.path} size={17} /> {baseName(preview.path)}
            </span>
          ) : (
            ""
          )
        }
        description={preview ? `${preview.path} · ${formatBytes(preview.size)} · ${languageLabel(preview.path)}` : undefined}
        size="xl"
        footer={
          preview ? (
            <>
              <Button size="sm" onClick={() => void downloadEntry(preview)}>
                <Download size={14} /> {t("c.download")}
              </Button>
              <CopyButton value={preview.path} label={t("c.copy")} />
              <Link href={previewLink(preview)} className="btn btn-sm btn-primary">
                <Pencil size={14} /> {t("repo.openInEditor")}
              </Link>
            </>
          ) : null
        }
      >
        {preview && token ? (
          <FilePreview
            key={preview.sha}
            path={preview.path}
            token={token}
            owner={owner}
            repo={repo}
            sha={preview.sha}
            size={preview.size}
            onDownload={() => downloadEntry(preview)}
          />
        ) : null}
      </Modal>

      {/* ---------------------------- add menu ---------------------------- */}
      <Modal
        open={dialog === "add"}
        onClose={closeDialog}
        title={t("repo.addFile")}
        description={t("repo.dropHint")}
        icon={<FilePlus2 size={18} />}
        size="md"
      >
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            { id: "newFile" as RepoDialog, Icon: FilePlus2, title: t("repo.newFile"), desc: t("ed.newFileTitle") },
            { id: "newFolder" as RepoDialog, Icon: FolderPlus, title: t("repo.newFolder"), desc: t("repo.folderKeep") },
            { id: "upload" as RepoDialog, Icon: Upload, title: t("repo.uploadFiles"), desc: t("repo.dropHint") },
            { id: "extract" as RepoDialog, Icon: Archive, title: t("repo.extract"), desc: t("repo.archiveOnly") },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-start transition hover:border-violet-400/40 hover:bg-white/[0.06]"
              onClick={() => {
                setMessageInput("");
                if (option.id === "newFile" || option.id === "newFolder") setPathInput(currentPath ? `${currentPath}/` : "");
                if (option.id === "upload") {
                  setUploadFolder(currentPath);
                  setUploads([]);
                }
                if (option.id === "extract") {
                  setExtractTarget(currentPath);
                  setExtractSource(archivePaths[0] ?? "");
                }
                setDialog(option.id);
              }}
            >
              <span className="flex items-center gap-2 text-[0.88rem] font-bold text-white">
                <option.Icon size={17} className="text-violet-300" /> {option.title}
              </span>
              <span className="mt-1 block text-[0.74rem] leading-relaxed text-slate-400">{option.desc}</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* --------------------------- new file/folder --------------------------- */}
      <Modal
        open={dialog === "newFile" || dialog === "newFolder"}
        onClose={closeDialog}
        title={dialog === "newFolder" ? t("repo.newFolder") : t("repo.newFile")}
        description={dialog === "newFolder" ? t("repo.folderKeep") : t("ed.pathLabel")}
        icon={dialog === "newFolder" ? <FolderPlus size={18} /> : <FilePlus2 size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={opBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" loading={opBusy} onClick={() => void (dialog === "newFolder" ? submitNewFolder() : submitNewFile())}>
              {t("c.create")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("repo.path")} required>
            <Input
              value={pathInput}
              onChange={(event) => setPathInput(event.target.value)}
              placeholder={dialog === "newFolder" ? "src/components" : t("repo.newFilePlaceholder")}
              dir="ltr"
              autoFocus
            />
          </Field>
          <Field label={`${t("repo.commitMessage")} — ${t("c.optional")}`}>
            <Input
              value={messageInput}
              onChange={(event) => setMessageInput(event.target.value)}
              placeholder={t("repo.commitPlaceholder")}
            />
          </Field>
        </div>
      </Modal>

      {/* ------------------------------ upload ------------------------------ */}
      <Modal
        open={dialog === "upload"}
        onClose={closeDialog}
        title={t("repo.uploadFiles")}
        description={t("repo.dropHint")}
        icon={<Upload size={18} />}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={opBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" onClick={() => void submitUpload()} loading={opBusy} disabled={uploads.length === 0}>
              <Upload size={15} /> {t("c.upload")} {uploads.length > 0 ? `(${uploads.length})` : ""}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`${t("c.folder")} — ${t("c.optional")}`} hint={t("repo.dropHint")}>
            <Input value={uploadFolder} onChange={(event) => setUploadFolder(event.target.value)} placeholder={currentPath || "src/assets"} dir="ltr" />
          </Field>

          <div
            className={cn(
              "rounded-2xl border-2 border-dashed p-5 text-center transition",
              dragging ? "border-violet-400/70 bg-violet-500/10" : "border-white/15 bg-white/[0.02] hover:border-violet-400/50",
            )}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => void onDropUploads(event)}
          >
            <Upload size={26} className="mx-auto text-violet-300" />
            <p className="mt-2 text-sm font-bold text-white">{t("repo.dropHere")}</p>
            <p className="mt-1 text-[0.76rem] text-slate-400">{t("repo.dropHint")}</p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={() => uploadFilesRef.current?.click()}>
                <FilePlus2 size={14} /> {t("repo.uploadFiles")}
              </Button>
              <Button size="sm" onClick={() => uploadFolderRef.current?.click()}>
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

          <Field label={`${t("repo.commitMessage")} — ${t("c.optional")}`}>
            <Input value={messageInput} onChange={(event) => setMessageInput(event.target.value)} placeholder={t("repo.uploadCommit", { n: uploads.length || 0 })} />
          </Field>
        </div>
      </Modal>

      {/* ------------------------------ extract ------------------------------ */}
      <Modal
        open={dialog === "extract"}
        onClose={closeDialog}
        title={t("repo.extract")}
        description={t("repo.archiveOnly")}
        icon={<Archive size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={opBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" loading={opBusy} onClick={() => void submitExtract()} disabled={!extractSource}>
              {t("repo.extract")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("c.file")} required>
            <Select value={extractSource} onChange={(event) => setExtractSource(event.target.value)}>
              <option value="">—</option>
              {archivePaths.map((path) => (
                <option key={path} value={path}>
                  {path}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("ed.extractHere")} hint={t("c.folder")}>
            <Input value={extractTarget} onChange={(event) => setExtractTarget(event.target.value)} placeholder={currentPath || ""} dir="ltr" />
          </Field>
        </div>
      </Modal>

      {/* ------------------------------ rename ------------------------------ */}
      <Modal
        open={dialog === "rename"}
        onClose={closeDialog}
        title={t("repo.rename")}
        description={t("repo.renameDesc")}
        icon={<Pencil size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={opBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" loading={opBusy} onClick={() => void submitRename()}>
              {t("c.rename")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("repo.path")} required>
            <Input value={pathInput} onChange={(event) => setPathInput(event.target.value)} dir="ltr" autoFocus />
          </Field>
          <Field label={`${t("repo.commitMessage")} — ${t("c.optional")}`}>
            <Input value={messageInput} onChange={(event) => setMessageInput(event.target.value)} placeholder={t("repo.commitPlaceholder")} />
          </Field>
          <p className="text-[0.74rem] text-slate-500">
            {renameSource?.isFolder ? t("repo.move") : t("c.rename")} · {renameSource?.path}
          </p>
        </div>
      </Modal>

      {/* ------------------------------ delete ------------------------------ */}
      <Modal
        open={dialog === "delete"}
        onClose={closeDialog}
        title={deleteSource?.isFolder ? t("repo.deleteFolder") : t("repo.deleteFile")}
        description={t("repo.deleteWarn", { path: deleteSource?.path ?? "" })}
        icon={<Trash2 size={18} />}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={opBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="danger" loading={opBusy} onClick={() => void submitDelete()}>
              {t("c.delete")}
            </Button>
          </>
        }
      >
        <Field label={`${t("repo.commitMessage")} — ${t("c.optional")}`}>
          <Input value={messageInput} onChange={(event) => setMessageInput(event.target.value)} placeholder={`Delete ${deleteSource?.path ?? ""}`} />
        </Field>
      </Modal>

      {/* --------------------------- new branch --------------------------- */}
      <Modal
        open={dialog === "newBranch"}
        onClose={closeDialog}
        title={t("repo.newBranch")}
        icon={<GitBranch size={18} />}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={opBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="primary" loading={opBusy} onClick={() => void submitNewBranch()}>
              {t("repo.createBranch")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t("repo.branchName")} required>
            <Input
              value={branchName}
              onChange={(event) => setBranchName(event.target.value)}
              placeholder={t("repo.branchNamePlaceholder")}
              dir="ltr"
              autoFocus
            />
          </Field>
          <Field label={t("repo.branchFrom")}>
            <Select value={branchFrom} onChange={(event) => setBranchFrom(event.target.value)}>
              {(branches.length > 0 ? branches : [{ name: info?.default_branch ?? "main", commit: { sha: "", url: "" } }]).map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>

      {/* --------------------------- delete branch --------------------------- */}
      <Modal
        open={dialog === "deleteBranch"}
        onClose={closeDialog}
        title={t("repo.branchDelete")}
        description={t("repo.branchDeleteWarn", { name: branchFrom })}
        icon={<Trash2 size={18} />}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={opBusy}>
              {t("c.cancel")}
            </Button>
            <Button variant="danger" loading={opBusy} onClick={() => void submitDeleteBranch()}>
              {t("c.delete")}
            </Button>
          </>
        }
      />

      <input ref={uploadFilesRef} type="file" multiple className="hidden" onChange={(event) => void onPickFiles(event)} />
      <input
        ref={(element) => {
          uploadFolderRef.current = element;
          if (element) {
            element.setAttribute("webkitdirectory", "");
            element.setAttribute("directory", "");
          }
        }}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => void onPickFiles(event)}
      />
    </div>
  );
}

export default function RepoPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl space-y-4">
          <Skeleton className="h-28 w-full rounded-3xl" />
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
      }
    >
      <RepoView />
    </Suspense>
  );
}
