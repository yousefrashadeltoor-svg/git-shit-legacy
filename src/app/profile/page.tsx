"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  BookMarked,
  Building2,
  Calendar,
  Code2,
  ExternalLink,
  Globe,
  Link2,
  MapPin,
  Star,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, Button, PageHeader, SignInGate, Skeleton, Stat } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { updateRepo, type GhRepo } from "@/lib/github";
import { errorMessage, formatDate, relTime } from "@/lib/utils";

export default function ProfilePage() {
  const { t, lang } = useI18n();
  const { token, user, repos, loading, refreshRepos } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);

  const owned = useMemo(
    () =>
      repos
        .filter((repo) => repo.owner?.login?.toLowerCase() === (user?.login ?? "").toLowerCase())
        .sort((a, b) => new Date(b.pushed_at ?? b.updated_at).getTime() - new Date(a.pushed_at ?? a.updated_at).getTime()),
    [repos, user?.login],
  );
  const totalStars = owned.reduce((sum, repo) => sum + repo.stargazers_count, 0);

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

  if (!token) return <SignInGate />;
  if (loading || !user) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-64 w-full rounded-3xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("profile.title")} icon={<UserRound size={22} />} />

      <section className="card relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -end-24 -top-24 h-64 w-64 rounded-full bg-violet-600/25 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row">
          <div className="flex flex-col items-center gap-3">
            <Avatar src={user.avatar_url} name={user.login} size={112} />
            <span className="chip chip-violet">
              {user.type === "Organization" ? t("profile.publicRepos") : t("c.you")}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-extrabold leading-tight text-white sm:text-3xl">{user.name ?? user.login}</h2>
            <p className="mt-0.5 text-[0.9rem] font-semibold text-violet-200" dir="ltr">
              @{user.login}
            </p>
            <p className="mt-3 max-w-2xl text-[0.86rem] leading-relaxed text-slate-300">{user.bio || t("profile.noBio")}</p>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[0.8rem] text-slate-300">
              <span className="flex items-center gap-2">
                <Users size={15} className="text-slate-500" />
                <b className="text-white">{user.followers}</b> {t("profile.followers")}
              </span>
              <span className="flex items-center gap-2">
                <UserRound size={15} className="text-slate-500" />
                <b className="text-white">{user.following}</b> {t("profile.following")}
              </span>
              <span className="flex items-center gap-2">
                <Building2 size={15} className="text-slate-500" />
                {user.company || t("profile.none")}
              </span>
              <span className="flex items-center gap-2">
                <MapPin size={15} className="text-slate-500" />
                {user.location || t("profile.noLocation")}
              </span>
              <span className="flex items-center gap-2">
                <Calendar size={15} className="text-slate-500" />
                {t("profile.joined", { date: formatDate(user.created_at, lang) })}
              </span>
              {user.blog ? (
                <a
                  href={user.blog.startsWith("http") ? user.blog : `https://${user.blog}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center gap-2 text-sky-300 hover:text-sky-200"
                  dir="ltr"
                >
                  <Link2 size={15} /> {user.blog}
                </a>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <a href={user.html_url} target="_blank" rel="noreferrer noopener" className="btn btn-sm">
                <ExternalLink size={14} /> {t("profile.viewOnGithub")}
              </a>
              <a href="https://github.com/settings/profile" target="_blank" rel="noreferrer noopener" className="btn btn-sm btn-ghost">
                {t("profile.editOnGithub")}
              </a>
              <Link href="/settings" className="btn btn-sm btn-ghost">
                {t("nav.settings")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("profile.publicRepos")} value={user.public_repos} icon={<BookMarked size={17} />} />
        <Stat label={t("profile.totalStars")} value={totalStars} icon={<Star size={17} />} />
        <Stat label={t("profile.followers")} value={user.followers} icon={<Users size={17} />} />
        <Stat label={t("home.stats.repos")} value={owned.length} icon={<Globe size={17} />} />
      </section>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-lg font-bold text-white">
            <BookMarked size={18} className="text-violet-300" /> {t("profile.repos")}
          </h3>
          <div className="flex items-center gap-2">
            <Link href="/repos" className="btn btn-sm btn-ghost">
              {t("profile.manage")}
            </Link>
            <Link href="/workspace" className="btn btn-sm">
              <Code2 size={14} /> {t("home.openEditor")}
            </Link>
          </div>
        </div>

        {owned.length === 0 ? (
          <div className="card p-8 text-center">
            <p className="text-sm font-bold text-white">{t("repos.empty")}</p>
            <p className="mt-1 text-[0.82rem] text-slate-400">{t("repos.emptyDesc")}</p>
            <Link href="/repos" className="btn btn-primary mt-4">
              {t("repos.new")}
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {owned.slice(0, 12).map((repo) => (
              <article key={repo.id} className="card card-hover p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.05] ring-1 ring-white/10">
                    <BookMarked size={16} className={repo.private ? "text-amber-300" : "text-violet-200"} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/repo?owner=${encodeURIComponent(repo.owner.login)}&name=${encodeURIComponent(repo.name)}`}
                      className="block truncate text-[0.9rem] font-bold text-white hover:text-violet-200"
                    >
                      {repo.name}
                    </Link>
                    <p className="mt-0.5 line-clamp-1 text-[0.76rem] text-slate-400">{repo.description || "—"}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.72rem] text-slate-400">
                      <span className={`chip ${repo.private ? "chip-amber" : "chip-emerald"}`}>
                        {repo.private ? t("c.private") : t("c.public")}
                      </span>
                      <span className="flex items-center gap-1">
                        <Star size={11} /> {repo.stargazers_count}
                      </span>
                      {repo.language ? <span>{repo.language}</span> : null}
                      <span>{relTime(repo.pushed_at ?? repo.updated_at, t)}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-1.5 border-t border-white/[0.07] pt-3">
                  <Link
                    href={`/repo?owner=${encodeURIComponent(repo.owner.login)}&name=${encodeURIComponent(repo.name)}`}
                    className="btn btn-sm"
                  >
                    {t("repos.open")}
                  </Link>
                  <Link
                    href={`/code?owner=${encodeURIComponent(repo.owner.login)}&name=${encodeURIComponent(repo.name)}`}
                    className="btn btn-sm btn-ghost"
                    title={t("home.openRepoEditor")}
                  >
                    <Code2 size={14} />
                  </Link>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ms-auto"
                    loading={busy === repo.full_name}
                    title={repo.private ? t("repos.makePublic") : t("repos.makePrivate")}
                    onClick={() => void toggleVisibility(repo)}
                  >
                    {repo.private ? <Globe size={14} /> : <span className="text-[0.72rem] font-bold">🔒</span>}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
