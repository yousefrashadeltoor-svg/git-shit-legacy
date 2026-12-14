"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2, Calendar, ExternalLink, Globe, KeyRound, Link2, Lock, Pencil, Plus, SquarePen, Star, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { FileIcon } from "@/components/FileIcon";
import { NewRepoModal } from "@/components/NewRepoModal";
import { Badge, Button, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Segmented, Skeleton, SpinnerBlock, Textarea } from "@/components/ui";
import { deleteRepo, getUserByName, getUserEvents, listReposFor, listStarred, listUserRepos, patchRepo, updateUser } from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { GHRepo } from "@/lib/types";
import { compactNumber, formatDate, langColor, repoUrl, timeAgo } from "@/lib/utils";

export default function ProfilePage() {
  return (
    <Suspense fallback={<SpinnerBlock />}>
      <ProfileInner />
    </Suspense>
  );
}

function ProfileInner() {
  const sp = useSearchParams();
  const { t, lang } = useI18n();
  const viewer = useApp((s) => s.user);
  const token = useApp((s) => s.token);
  const setUser = useApp((s) => s.setUser);

  const lookup = sp.get("u") ?? "";
  const login = lookup || viewer?.login || "";
  const isSelf = Boolean(viewer && login.toLowerCase() === viewer.login.toLowerCase());

  const [tab, setTab] = useState<"repos" | "starred" | "activity">("repos");
  const [editOpen, setEditOpen] = useState(false);
  const [repoModal, setRepoModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);
  const [deleting, setDeleting] = useState<GHRepo | null>(null);
  const [confirmText, setConfirmText] = useState("");

  const [form, setForm] = useState({ name: "", bio: "", company: "", location: "", blog: "", twitter_username: "" });

  const profile = useAsync(() => getUserByName(login), [login, token, reload], { enabled: Boolean(login) });

  useEffect(() => {
    const info = profile.data;
    if (!info) return;
    setForm({
      name: info.name ?? "",
      bio: info.bio ?? "",
      company: info.company ?? "",
      location: info.location ?? "",
      blog: info.blog ?? "",
      twitter_username: info.twitter_username ?? "",
    });
  }, [profile.data]);

  const repos = useAsync<GHRepo[]>(() => (isSelf && token ? listUserRepos() : listReposFor(login)), [login, isSelf, token, reload], {
    enabled: Boolean(login),
  });
  const starred = useAsync<GHRepo[]>(() => listStarred(), [token, reload], { enabled: Boolean(isSelf && token && tab === "starred") });
  const events = useAsync(() => getUserEvents(login), [login, reload], { enabled: Boolean(login && tab === "activity") });

  const languageStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const repo of repos.data ?? []) {
      if (repo.language) counts[repo.language] = (counts[repo.language] ?? 0) + 1;
    }
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0) || 1;
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value]) => ({ name, value, percent: (value / total) * 100 }));
  }, [repos.data]);

  const saveProfile = async () => {
    setSaving(true);
    try {
      const updated = await updateUser({
        name: form.name || null,
        bio: form.bio || null,
        company: form.company || null,
        location: form.location || null,
        blog: form.blog || null,
        twitter_username: form.twitter_username || null,
      });
      setUser(updated);
      toast.success(t("profile.saved"));
      setEditOpen(false);
      setReload((n) => n + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"), {
        description: "Updating the profile needs the user scope on a classic token.",
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleVisibility = async (repo: GHRepo) => {
    try {
      await patchRepo(repo.owner.login, repo.name, { private: !repo.private });
      toast.success(`${repo.full_name}: ${!repo.private ? t("common.private") : t("common.public")}`);
      setReload((n) => n + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    }
  };

  const toggleArchive = async (repo: GHRepo) => {
    try {
      await patchRepo(repo.owner.login, repo.name, { archived: !repo.archived });
      toast.success(`${repo.full_name}: ${!repo.archived ? t("common.archived") : t("common.active")}`);
      setReload((n) => n + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    }
  };

  const removeRepo = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await deleteRepo(deleting.owner.login, deleting.name);
      toast.success(`${deleting.full_name} ${t("repo.deleted")}`);
      setDeleting(null);
      setConfirmText("");
      setReload((n) => n + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  if (!login) {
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

  if (profile.error) return <ErrorState error={profile.error} onRetry={profile.refresh} />;
  if (!profile.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const info = profile.data;
  const repoList = repos.data ?? [];
  const totalStars = repoList.reduce((sum, repo) => sum + repo.stargazers_count, 0);

  return (
    <div>
      <section className="card relative overflow-hidden p-5 sm:p-6">
        <div className="absolute inset-x-0 top-0 h-24 bg-[linear-gradient(120deg,var(--gs-accent),var(--gs-accent2))] opacity-20" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={info.avatar_url} alt={info.login} className="size-24 rounded-3xl border-2 border-surface object-cover shadow-xl sm:size-28" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-fg">{info.name ?? info.login}</h1>
              <span className="text-sm text-muted" dir="ltr">
                @{info.login}
              </span>
              {isSelf ? <Badge tone="accent">{t("common.signedInAs")}</Badge> : null}
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{info.bio || t("common.noDescription")}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
              {info.company ? (
                <span className="flex items-center gap-1.5">
                  <Building2 className="size-3.5" />
                  {info.company}
                </span>
              ) : null}
              {info.location ? (
                <span className="flex items-center gap-1.5">
                  <Globe className="size-3.5" />
                  {info.location}
                </span>
              ) : null}
              {info.blog ? (
                <a
                  href={info.blog.startsWith("http") ? info.blog : `https://${info.blog}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-accent hover:underline"
                  dir="ltr"
                >
                  <Link2 className="size-3.5" />
                  {info.blog}
                </a>
              ) : null}
              <span className="flex items-center gap-1.5">
                <Calendar className="size-3.5" />
                {t("profile.joined")} {formatDate(info.created_at, lang)}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <Users className="size-3.5" />
                <b className="text-fg">{compactNumber(info.followers, lang)}</b> {t("common.followers")}
              </span>
              <span>
                <b className="text-fg">{compactNumber(info.following, lang)}</b> {t("common.following")}
              </span>
              <span>
                <b className="text-fg">{repoList.length}</b> {t("common.repositories")}
              </span>
              <span className="flex items-center gap-1.5">
                <Star className="size-3.5" />
                <b className="text-fg">{compactNumber(totalStars, lang)}</b> {t("common.stars")}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-2">
            {isSelf ? (
              <>
                <Button variant="primary" size="sm" onClick={() => setRepoModal(true)}>
                  <Plus className="size-4" />
                  {t("common.newRepository")}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
                  <Pencil className="size-3.5" />
                  {t("common.editProfile")}
                </Button>
              </>
            ) : (
              <a href={info.html_url} target="_blank" rel="noreferrer">
                <Button variant="secondary" size="sm">
                  <ExternalLink className="size-3.5" />
                  GitHub
                </Button>
              </a>
            )}
          </div>
        </div>
      </section>

      {languageStats.length ? (
        <section className="card mt-4 p-5">
          <h2 className="text-xs font-semibold text-muted">{t("profile.languages")}</h2>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full">
            {languageStats.map((item) => (
              <span key={item.name} style={{ width: `${item.percent}%`, background: langColor(item.name) }} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            {languageStats.map((item) => (
              <span key={item.name} className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className="size-2 rounded-full" style={{ background: langColor(item.name) }} />
                {item.name} · {item.percent.toFixed(0)}%
              </span>
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "repos", label: `${t("profile.repos")} (${repoList.length})` },
            { value: "starred", label: t("profile.starred") },
            { value: "activity", label: t("profile.activity") },
          ]}
        />
        {tab === "repos" && isSelf ? (
          <Button size="sm" variant="secondary" onClick={() => setRepoModal(true)}>
            <Plus className="size-4" />
            {t("common.newRepository")}
          </Button>
        ) : null}
      </div>

      {tab === "repos" ? (
        repos.loading && !repos.data ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-28" />
            ))}
          </div>
        ) : repoList.length === 0 ? (
          <EmptyState className="mt-4" icon={<FileIcon path="README.md" size={22} />} title={t("home.noRepos")} />
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {repoList.map((repo) => (
              <div key={repo.id} className="card card-hover flex flex-col p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <FileIcon path="README.md" size={18} />
                  <Link
                    href={repoUrl(repo.owner.login, repo.name)}
                    className="min-w-0 flex-1 truncate text-sm font-semibold text-fg hover:text-accent"
                    dir="ltr"
                  >
                    {repo.name}
                  </Link>
                  <Badge tone={repo.private ? "warn" : "accent"}>
                    {repo.private ? <Lock className="size-3" /> : null}
                    {repo.private ? t("common.private") : t("common.public")}
                  </Badge>
                  {repo.archived ? <Badge tone="danger">{t("common.archived")}</Badge> : null}
                </div>
                <p className="mt-2 line-clamp-2 min-h-9 text-xs leading-relaxed text-muted">{repo.description || t("common.noDescription")}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-faint">
                  {repo.language ? (
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: langColor(repo.language) }} />
                      {repo.language}
                    </span>
                  ) : null}
                  <span className="flex items-center gap-1">
                    <Star className="size-3" /> {repo.stargazers_count}
                  </span>
                  <span>{timeAgo(repo.pushed_at ?? repo.updated_at, lang)}</span>
                </div>
                {isSelf && repo.permissions?.admin !== false ? (
                  <div className="mt-3 flex items-center gap-1 border-t border-line pt-3">
                    <Link href={`/repo/editor?o=${encodeURIComponent(repo.owner.login)}&r=${encodeURIComponent(repo.name)}`}>
                      <Button size="xs" variant="ghost" title={t("repo.editor")}>
                        <SquarePen className="size-3.5" />
                      </Button>
                    </Link>
                    <Button
                      size="xs"
                      variant="ghost"
                      title={repo.private ? t("common.public") : t("common.private")}
                      onClick={() => toggleVisibility(repo)}
                    >
                      {repo.private ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                    </Button>
                    <Button size="xs" variant="ghost" title={t("common.archived")} onClick={() => toggleArchive(repo)}>
                      <Star className="size-3.5" />
                    </Button>
                    <Button size="xs" variant="ghost" className="ms-auto text-danger" onClick={() => setDeleting(repo)}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )
      ) : null}

      {tab === "starred" ? (
        !isSelf || !token ? (
          <EmptyState className="mt-4" icon={<Star className="size-5" />} title={t("common.starred")} description={t("common.authRequired")} />
        ) : starred.loading ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-24" />
            ))}
          </div>
        ) : (starred.data ?? []).length === 0 ? (
          <EmptyState className="mt-4" icon={<Star className="size-5" />} title={t("common.empty")} />
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(starred.data ?? []).map((repo) => (
              <Link key={repo.id} href={repoUrl(repo.owner.login, repo.name)} className="card card-hover p-4">
                <p className="truncate text-sm font-semibold text-fg" dir="ltr">
                  {repo.full_name}
                </p>
                <p className="mt-1 line-clamp-2 text-xs text-muted">{repo.description || t("common.noDescription")}</p>
                <p className="mt-2 text-[11px] text-faint">
                  {repo.language ?? "—"} · ★ {compactNumber(repo.stargazers_count, lang)}
                </p>
              </Link>
            ))}
          </div>
        )
      ) : null}

      {tab === "activity" ? (
        events.loading && !events.data ? (
          <Skeleton className="mt-4 h-48" />
        ) : (events.data ?? []).length === 0 ? (
          <EmptyState className="mt-4" icon={<Users className="size-5" />} title={t("profile.noActivity")} />
        ) : (
          <div className="card mt-4 divide-y divide-line">
            {(events.data ?? []).slice(0, 25).map((event) => (
              <div key={event.id} className="flex items-start gap-3 p-3.5">
                <FileIcon path="README.md" size={16} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-fg">
                    <b>{event.type.replace("Event", "")}</b> · {event.repo.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-faint">{timeAgo(event.created_at, lang)}</p>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={t("profile.editTitle")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" onClick={saveProfile} loading={saving}>
              {t("common.save")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t("common.name")}>
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label={t("common.bio")}>
            <Textarea value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} rows={3} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("common.company")}>
              <Input value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} />
            </Field>
            <Field label={t("common.location")}>
              <Input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
            </Field>
            <Field label={t("common.website")}>
              <Input value={form.blog} onChange={(event) => setForm({ ...form, blog: event.target.value })} dir="ltr" />
            </Field>
            <Field label="X / Twitter">
              <Input value={form.twitter_username} onChange={(event) => setForm({ ...form, twitter_username: event.target.value })} dir="ltr" />
            </Field>
          </div>
        </div>
      </Modal>

      <NewRepoModal open={repoModal} onClose={() => setRepoModal(false)} onCreated={() => setReload((n) => n + 1)} />

      <Modal
        open={Boolean(deleting)}
        onClose={() => {
          setDeleting(null);
          setConfirmText("");
        }}
        title={t("common.deleteRepository")}
        description={deleting?.full_name}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" loading={saving} disabled={confirmText !== deleting?.name} onClick={removeRepo}>
              <Trash2 className="size-4" />
              {t("common.delete")}
            </Button>
          </>
        }
      >
        <Field label={t("common.confirmDelete")}>
          <Input value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder={deleting?.name} dir="ltr" autoFocus />
        </Field>
      </Modal>
    </div>
  );
}
