"use client";

import { GitBranch, KeyRound, LayoutGrid, List, Lock, Plus, RefreshCw, Settings2, SquarePen, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { NewRepoModal } from "@/components/NewRepoModal";
import { Badge, Button, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Segmented, Select, Skeleton } from "@/components/ui";
import { FileIcon } from "@/components/FileIcon";
import { deleteRepo, listUserRepos } from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { GHRepo } from "@/lib/types";
import { compactNumber, langColor, repoUrl, timeAgo } from "@/lib/utils";

type Filter = "all" | "public" | "private" | "forks" | "archived";
type Sort = "updated" | "created" | "name" | "stars";

export default function ReposPage() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const token = useApp((s) => s.token);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("updated");
  const [view, setView] = useState<"grid" | "list">("list");
  const [modalOpen, setModalOpen] = useState(false);
  const [deleting, setDeleting] = useState<GHRepo | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [working, setWorking] = useState(false);

  const repos = useAsync<GHRepo[]>(() => listUserRepos(), [token], { enabled: Boolean(token) });

  const visible = useMemo(() => {
    const list = (repos.data ?? []).filter((repo) => {
      if (filter === "public" && repo.private) return false;
      if (filter === "private" && !repo.private) return false;
      if (filter === "forks" && !repo.fork) return false;
      if (filter === "archived" && !repo.archived) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        repo.name.toLowerCase().includes(q) ||
        repo.full_name.toLowerCase().includes(q) ||
        (repo.description ?? "").toLowerCase().includes(q) ||
        (repo.language ?? "").toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "stars") return b.stargazers_count - a.stargazers_count;
      if (sort === "created") return +new Date(b.created_at) - +new Date(a.created_at);
      return +new Date(b.pushed_at ?? b.updated_at) - +new Date(a.pushed_at ?? a.updated_at);
    });
  }, [repos.data, filter, query, sort]);

  const confirmDelete = async () => {
    if (!deleting) return;
    setWorking(true);
    try {
      await deleteRepo(deleting.owner.login, deleting.name);
      toast.success(`${deleting.full_name} ${t("repo.deleted")}`);
      setDeleting(null);
      setConfirmText("");
      await repos.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setWorking(false);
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

  return (
    <div>
      <PageHeader
        title={t("repos.title")}
        subtitle={`${(repos.data ?? []).length} ${t("common.repositories")}`}
        icon={<GitBranch className="size-5" />}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void repos.refresh()} loading={repos.loading}>
              <RefreshCw className="size-3.5" />
              {t("common.refresh")}
            </Button>
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="size-4" />
              {t("repos.new")}
            </Button>
          </>
        }
      />

      <div className="card mb-5 flex flex-wrap items-center gap-3 p-3">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("repos.filter")} className="h-9 min-w-48 flex-1" />
        <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="h-9 w-auto">
          <option value="all">{t("common.all")}</option>
          <option value="public">{t("common.public")}</option>
          <option value="private">{t("common.private")}</option>
          <option value="forks">{t("common.fork")}</option>
          <option value="archived">{t("common.archived")}</option>
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 w-auto">
          <option value="updated">{t("repos.sort.updated")}</option>
          <option value="created">{t("repos.sort.created")}</option>
          <option value="name">{t("repos.sort.name")}</option>
          <option value="stars">{t("repos.sort.stars")}</option>
        </Select>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "list", label: <List className="size-3.5" /> },
            { value: "grid", label: <LayoutGrid className="size-3.5" /> },
          ]}
        />
      </div>

      {repos.loading ? (
        <div className="grid gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : repos.error ? (
        <ErrorState error={repos.error} onRetry={repos.refresh} retryLabel={t("common.retry")} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<GitBranch className="size-5" />}
          title={t("repos.empty.title")}
          description={t("repos.empty.desc")}
          action={
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              <Plus className="size-4" />
              {t("repos.new")}
            </Button>
          }
        />
      ) : view === "grid" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((repo) => (
            <div key={repo.id} className="card card-hover flex flex-col p-4">
              <div className="flex items-start gap-2">
                <FileIcon path="README.md" size={18} />
                <Link href={repoUrl(repo.owner.login, repo.name)} className="min-w-0 flex-1 truncate text-sm font-semibold text-fg hover:text-accent" dir="ltr">
                  {repo.name}
                </Link>
                <Badge tone={repo.private ? "warn" : "accent"}>{repo.private ? <Lock className="size-3" /> : null}</Badge>
              </div>
              <p className="mt-2 line-clamp-2 min-h-9 text-xs leading-relaxed text-muted">{repo.description || t("common.noDescription")}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-faint">
                {repo.language ? (
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: langColor(repo.language) }} />
                    {repo.language}
                  </span>
                ) : null}
                <span className="flex items-center gap-1">
                  <Star className="size-3" /> {compactNumber(repo.stargazers_count, lang)}
                </span>
                <span>{timeAgo(repo.pushed_at ?? repo.updated_at, lang)}</span>
              </div>
              <div className="mt-3 flex items-center gap-1.5 border-t border-line pt-3">
                <Link href={repoUrl(repo.owner.login, repo.name)}>
                  <Button size="xs" variant="secondary">
                    {t("common.open")}
                  </Button>
                </Link>
                <Link href={`/repo/editor?o=${encodeURIComponent(repo.owner.login)}&r=${encodeURIComponent(repo.name)}`}>
                  <Button size="xs" variant="ghost">
                    <SquarePen className="size-3.5" />
                  </Button>
                </Link>
                <Link href={`/repo/settings?o=${encodeURIComponent(repo.owner.login)}&r=${encodeURIComponent(repo.name)}`}>
                  <Button size="xs" variant="ghost">
                    <Settings2 className="size-3.5" />
                  </Button>
                </Link>
                <Button size="xs" variant="ghost" className="ms-auto text-danger" onClick={() => setDeleting(repo)}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {visible.map((repo) => (
            <div key={repo.id} className="flex flex-wrap items-start gap-3 p-4 transition-colors hover:bg-elev/40">
              <FileIcon path="README.md" size={18} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={repoUrl(repo.owner.login, repo.name)} className="truncate text-sm font-semibold text-fg hover:text-accent" dir="ltr">
                    {repo.owner.login}/{repo.name}
                  </Link>
                  <Badge tone={repo.private ? "warn" : "accent"}>
                    {repo.private ? <Lock className="size-3" /> : null}
                    {repo.private ? t("common.private") : t("common.public")}
                  </Badge>
                  {repo.fork ? <Badge tone="outline">{t("common.fork")}</Badge> : null}
                  {repo.archived ? <Badge tone="danger">{t("common.archived")}</Badge> : null}
                </div>
                <p className="mt-1 line-clamp-1 text-xs text-muted">{repo.description || t("common.noDescription")}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-faint">
                  {repo.language ? (
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: langColor(repo.language) }} />
                      {repo.language}
                    </span>
                  ) : null}
                  <span className="flex items-center gap-1">
                    <Star className="size-3" /> {compactNumber(repo.stargazers_count, lang)}
                  </span>
                  <span>
                    {t("common.updated")} {timeAgo(repo.pushed_at ?? repo.updated_at, lang)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Link href={`/repo/editor?o=${encodeURIComponent(repo.owner.login)}&r=${encodeURIComponent(repo.name)}`}>
                  <Button size="xs" variant="ghost" title={t("repo.editor")}>
                    <SquarePen className="size-3.5" />
                  </Button>
                </Link>
                <Link href={`/repo/settings?o=${encodeURIComponent(repo.owner.login)}&r=${encodeURIComponent(repo.name)}`}>
                  <Button size="xs" variant="ghost" title={t("common.settings")}>
                    <Settings2 className="size-3.5" />
                  </Button>
                </Link>
                <Button size="xs" variant="ghost" className="text-danger" title={t("common.delete")} onClick={() => setDeleting(repo)}>
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <NewRepoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={(repo) => {
          router.push(repoUrl(repo.owner.login, repo.name));
        }}
      />

      <Modal
        open={Boolean(deleting)}
        onClose={() => {
          setDeleting(null);
          setConfirmText("");
        }}
        title={t("common.deleteRepository")}
        description={`${deleting?.full_name ?? ""} — this permanently deletes the repository, its code and its history.`}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setDeleting(null);
                setConfirmText("");
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button variant="danger" loading={working} disabled={confirmText !== deleting?.name} onClick={confirmDelete}>
              <Trash2 className="size-4" />
              {t("common.delete")}
            </Button>
          </>
        }
      >
        <Field label={t("common.confirmDelete")}>
          <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={deleting?.name} dir="ltr" />
        </Field>
      </Modal>
    </div>
  );
}
