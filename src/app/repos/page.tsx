"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BookMarked, Code2, Globe, Lock, Plus, Rocket, Search, Star, Trash2, GitFork, Clock } from "lucide-react";
import { toast } from "sonner";
import { Button, EmptyState, Field, Input, Modal, PageHeader, Select, SignInGate, Skeleton } from "@/components/ui";
import { NewRepoDialog } from "@/components/NewRepoDialog";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { deleteRepo, updateRepo, type GhRepo } from "@/lib/github";
import { errorMessage, relTime } from "@/lib/utils";

type SortKey = "updated" | "name" | "stars" | "created";

export default function ReposPage() {
  const { t } = useI18n();
  const { token, repos, refreshRepos, signOut, loading } = useAuth();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("updated");
  const [newOpen, setNewOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GhRepo | null>(null);
  const [deleteInput, setDeleteInput] = useState("");
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = repos.filter(
      (repo) =>
        !needle ||
        repo.full_name.toLowerCase().includes(needle) ||
        (repo.description ?? "").toLowerCase().includes(needle) ||
        (repo.language ?? "").toLowerCase().includes(needle),
    );
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sort === "name") return a.full_name.localeCompare(b.full_name);
      if (sort === "stars") return b.stargazers_count - a.stargazers_count;
      if (sort === "created") return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      return new Date(b.pushed_at ?? b.updated_at).getTime() - new Date(a.pushed_at ?? a.updated_at).getTime();
    });
    return sorted;
  }, [repos, query, sort]);

  const toggleVisibility = async (repo: GhRepo) => {
    if (!token) return;
    setBusy(repo.full_name);
    try {
      await updateRepo(token, repo.owner.login, repo.name, { private: !repo.private });
      toast.success(t("repos.visibilityChanged"));
      await refreshRepos();
    } catch (error) {
      toast.error(t(errorMessage(error)));
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = async () => {
    if (!token || !deleteTarget) return;
    if (deleteInput.trim() !== deleteTarget.name) return;
    setDeleting(true);
    try {
      await deleteRepo(token, deleteTarget.owner.login, deleteTarget.name);
      toast.success(t("repos.deleted"));
      setDeleteTarget(null);
      setDeleteInput("");
      await refreshRepos();
    } catch (error) {
      toast.error(t(errorMessage(error)));
    } finally {
      setDeleting(false);
    }
  };

  if (!token) return <SignInGate />;

  return (
    <div>
      <PageHeader
        title={t("repos.title")}
        subtitle={t("repos.subtitle")}
        icon={<BookMarked size={22} />}
        actions={
          <>
            <span className="chip">{t("repos.count", { n: filtered.length })}</span>
            <Button variant="primary" onClick={() => setNewOpen(true)}>
              <Plus size={16} /> {t("repos.new")}
            </Button>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-500" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("repos.search")}
            className="ps-9"
          />
        </div>
        <Select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="w-full sm:w-52">
          <option value="updated">{t("repos.sort.updated")}</option>
          <option value="name">{t("repos.sort.name")}</option>
          <option value="stars">{t("repos.sort.stars")}</option>
          <option value="created">{t("repos.sort.created")}</option>
        </Select>
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div key={index} className="card space-y-3 p-5">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<BookMarked size={24} />}
            title={repos.length === 0 ? t("repos.empty") : t("explore.noResults")}
            description={repos.length === 0 ? t("repos.emptyDesc") : undefined}
            action={
              <Button variant="primary" onClick={() => setNewOpen(true)}>
                <Rocket size={15} /> {t("repos.new")}
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((repo) => (
            <article key={repo.id} className="card card-hover flex flex-col p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/[0.05] ring-1 ring-white/10">
                  <BookMarked size={18} className={repo.private ? "text-amber-300" : "text-violet-200"} />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/repo?owner=${encodeURIComponent(repo.owner.login)}&name=${encodeURIComponent(repo.name)}`}
                    className="block truncate text-[0.95rem] font-bold text-white transition hover:text-violet-200"
                    dir="ltr"
                  >
                    {repo.full_name}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.7rem] text-slate-400">
                    <span className={`chip ${repo.private ? "chip-amber" : "chip-emerald"}`}>
                      {repo.private ? <Lock size={11} /> : <Globe size={11} />}
                      {repo.private ? t("repos.private") : t("repos.public")}
                    </span>
                    {repo.archived ? <span className="chip">{t("repo.archived")}</span> : null}
                    <span>{t("repos.updated", { when: relTime(repo.pushed_at ?? repo.updated_at, t) })}</span>
                  </p>
                </div>
              </div>

              <p className="mt-3 line-clamp-2 min-h-[2.4rem] text-[0.8rem] leading-relaxed text-slate-300">
                {repo.description || "—"}
              </p>

              {repo.topics && repo.topics.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {repo.topics.slice(0, 4).map((topic) => (
                    <span key={topic} className="chip chip-violet">
                      #{topic}
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-3 text-[0.75rem] text-slate-400">
                {repo.language ? (
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-gradient-to-br from-violet-400 to-cyan-300" />
                    {repo.language}
                  </span>
                ) : null}
                <span className="flex items-center gap-1">
                  <Star size={13} /> {repo.stargazers_count}
                </span>
                <span className="flex items-center gap-1">
                  <GitFork size={13} /> {repo.forks_count}
                </span>
                <span className="flex items-center gap-1">
                  <Clock size={13} /> {relTime(repo.updated_at, t)}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-3">
                <Link href={`/repo?owner=${encodeURIComponent(repo.owner.login)}&name=${encodeURIComponent(repo.name)}`} className="btn btn-sm btn-primary">
                  {t("repos.open")}
                </Link>
                <Link
                  href={`/code?owner=${encodeURIComponent(repo.owner.login)}&name=${encodeURIComponent(repo.name)}`}
                  className="btn btn-sm"
                  title={t("home.openRepoEditor")}
                >
                  <Code2 size={14} />
                </Link>
                <Button
                  size="sm"
                  variant="ghost"
                  title={repo.private ? t("repos.makePublic") : t("repos.makePrivate")}
                  loading={busy === repo.full_name}
                  onClick={() => void toggleVisibility(repo)}
                >
                  {repo.private ? <Globe size={14} /> : <Lock size={14} />}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ms-auto text-rose-300 hover:bg-rose-500/15"
                  title={t("repos.delete")}
                  onClick={() => {
                    setDeleteTarget(repo);
                    setDeleteInput("");
                  }}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <NewRepoDialog open={newOpen} onClose={() => setNewOpen(false)} />

      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title={t("repos.delete")}
        description={deleteTarget ? t("repos.deleteWarn", { name: deleteTarget.full_name }) : undefined}
        icon={<Trash2 size={18} />}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              {t("c.cancel")}
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              disabled={!deleteTarget || deleteInput.trim() !== deleteTarget.name}
              onClick={() => void confirmDelete()}
            >
              {t("c.delete")}
            </Button>
          </>
        }
      >
        <Field label={deleteTarget ? t("repos.deleteConfirm", { name: deleteTarget.name }) : ""} required>
          <Input
            value={deleteInput}
            onChange={(event) => setDeleteInput(event.target.value)}
            placeholder={deleteTarget?.name ?? ""}
            dir="ltr"
            autoFocus
          />
        </Field>
      </Modal>

      <div className="mt-6 flex justify-center">
        <Button size="sm" variant="ghost" onClick={signOut}>
          {t("c.signOut")}
        </Button>
      </div>
    </div>
  );
}
