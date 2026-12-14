"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  BookMarked,
  Code2,
  Compass,
  Eye,
  KeyRound,
  Languages,
  Lock,
  Pencil,
  Rocket,
  Sparkles,
  SquareTerminal,
  Star,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import { AuthMethodsPanel } from "@/components/AuthMethods";
import { NewRepoDialog } from "@/components/NewRepoDialog";
import { Avatar, Button, Skeleton, Stat } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { getUserEvents, type GhEvent } from "@/lib/github";
import { getRecentRepos, type RecentRepo } from "@/lib/recent";
import { formatDate, relTime } from "@/lib/utils";

function eventKey(type: string): string {
  switch (type) {
    case "PushEvent":
      return "ev.push";
    case "WatchEvent":
      return "ev.star";
    case "CreateEvent":
      return "ev.create";
    case "IssuesEvent":
    case "IssueCommentEvent":
      return "ev.issues";
    case "PullRequestEvent":
    case "PullRequestReviewEvent":
    case "PullRequestReviewCommentEvent":
      return "ev.pr";
    case "ForkEvent":
      return "ev.fork";
    case "ReleaseEvent":
      return "ev.release";
    case "DeleteEvent":
      return "ev.delete";
    case "CommitCommentEvent":
      return "ev.comment";
    default:
      return "ev.other";
  }
}

const FEATURES: Array<{ icon: ReactNode; titleKey: string; textKey: string }> = [
  { icon: <Upload size={18} />, titleKey: "home.feature1Title", textKey: "home.feature1" },
  { icon: <Pencil size={18} />, titleKey: "home.feature2Title", textKey: "home.feature2" },
  { icon: <Eye size={18} />, titleKey: "home.feature3Title", textKey: "home.feature3" },
  { icon: <Code2 size={18} />, titleKey: "home.feature4Title", textKey: "home.feature4" },
  { icon: <Languages size={18} />, titleKey: "home.feature5Title", textKey: "home.feature5" },
  { icon: <Lock size={18} />, titleKey: "home.feature6Title", textKey: "home.feature6" },
];

function ActionCard({
  href,
  onClick,
  icon,
  title,
  desc,
}: {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  title: string;
  desc: string;
}) {
  const inner = (
    <div className="card card-hover flex h-full items-start gap-3 p-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-cyan-400/15 text-violet-100 ring-1 ring-white/10">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-white">{title}</span>
        <span className="mt-1 block text-[0.76rem] leading-relaxed text-slate-400">{desc}</span>
      </span>
    </div>
  );
  if (href) {
    return (
      <Link href={href} className="block h-full">
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className="block h-full w-full text-start">
      {inner}
    </button>
  );
}

export default function HomePage() {
  const { t, lang } = useI18n();
  const { token, user, repos, loading } = useAuth();
  const [newRepoOpen, setNewRepoOpen] = useState(false);
  const [events, setEvents] = useState<GhEvent[] | null>(null);
  const [recent, setRecent] = useState<RecentRepo[]>([]);
  const [unread, setUnread] = useState<number | null>(null);

  useEffect(() => {
    setRecent(getRecentRepos());
  }, [token]);

  useEffect(() => {
    if (!token || !user) {
      setEvents(null);
      setUnread(null);
      return;
    }
    let cancelled = false;
    getUserEvents(token, user.login)
      .then((list) => {
        if (!cancelled) setEvents(list);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      });
    import("@/lib/github")
      .then((module) => module.listNotifications(token))
      .then((list) => {
        if (!cancelled) setUnread(list.filter((item) => item.unread).length);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token, user]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 pt-10">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div className="mx-auto max-w-6xl">
        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-violet-600/25 via-[#0a0d18] to-cyan-500/10 p-6 text-center sm:p-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="chip chip-violet mx-auto">
              <Sparkles size={12} /> {t("app.tagline")}
            </span>
            <h1 className="mx-auto mt-4 max-w-3xl text-balance text-3xl font-extrabold leading-tight text-white sm:text-5xl">
              {t("home.heroTitle")}
            </h1>
            <p className="mx-auto mt-4 max-w-3xl text-[0.9rem] leading-relaxed text-slate-300 sm:text-base">
              {t("home.heroDesc")}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <a href="#connect" className="btn btn-primary px-6 py-3 text-base">
                <KeyRound size={17} /> {t("home.start")}
              </a>
              <span className="chip">
                🔒 {t("home.noToken")}
              </span>
            </div>
          </motion.div>

          <div className="mt-9 grid gap-3 text-start sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, index) => (
              <motion.div
                key={feature.titleKey}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.08 * index, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-violet-400/40 hover:bg-white/[0.06]"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500/30 to-cyan-400/15 text-violet-100">
                  {feature.icon}
                </span>
                <p className="mt-3 text-sm font-bold text-white">{t(feature.titleKey)}</p>
                <p className="mt-1 text-[0.78rem] leading-relaxed text-slate-400">{t(feature.textKey)}</p>
              </motion.div>
            ))}
          </div>
        </section>

        <section id="connect" className="mx-auto mt-8 max-w-3xl scroll-mt-24">
          <h2 className="mb-2 text-center text-xl font-bold text-white sm:text-2xl">{t("auth.title")}</h2>
          <p className="mx-auto mb-5 max-w-2xl text-center text-[0.84rem] leading-relaxed text-slate-400">{t("auth.desc")}</p>
          <AuthMethodsPanel />
        </section>
      </div>
    );
  }

  const owned = repos.filter((repo) => repo.owner?.login?.toLowerCase() === user.login.toLowerCase());
  const totalStars = owned.reduce((sum, repo) => sum + (repo.stargazers_count ?? 0), 0);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <section className="card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -end-20 -top-24 h-64 w-64 rounded-full bg-violet-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -start-10 h-56 w-56 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <Avatar src={user.avatar_url} name={user.login} size={58} />
          <div className="min-w-0">
            <p className="text-[0.78rem] font-semibold text-violet-200">{t("home.welcome")} 👋</p>
            <h1 className="truncate text-2xl font-extrabold leading-tight text-white sm:text-3xl">{user.name ?? user.login}</h1>
            <p className="truncate text-[0.8rem] text-slate-400">
              @{user.login} · {t("profile.memberSince", { date: formatDate(user.created_at, lang) })}
            </p>
          </div>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <Link href="/profile" className="btn btn-sm">
              <Users size={15} /> {t("nav.profile")}
            </Link>
            <Button variant="primary" size="sm" onClick={() => setNewRepoOpen(true)}>
              <Rocket size={15} /> {t("repos.new")}
            </Button>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("home.stats.repos")} value={owned.length} icon={<BookMarked size={17} />} />
        <Stat label={t("home.stats.stars")} value={totalStars} icon={<Star size={17} />} />
        <Stat label={t("home.stats.followers")} value={user.followers} icon={<Users size={17} />} />
        <Stat label={t("home.stats.unread")} value={unread ?? "—"} icon={<Bell size={17} />} />
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-white">
          <Zap size={16} className="text-violet-300" /> {t("home.quickActions")}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ActionCard
            onClick={() => setNewRepoOpen(true)}
            icon={<Rocket size={19} />}
            title={t("home.newRepo")}
            desc={t("home.newRepoDesc")}
          />
          <ActionCard href="/workspace" icon={<Code2 size={19} />} title={t("home.openEditor")} desc={t("home.openEditorDesc")} />
          <ActionCard href="/code" icon={<SquareTerminal size={19} />} title={t("home.openRepoEditor")} desc={t("home.openRepoEditorDesc")} />
          <ActionCard href="/repos" icon={<Upload size={19} />} title={t("c.upload")} desc={t("home.uploadDesc")} />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Sparkles size={16} className="text-violet-300" /> {t("home.recent")}
            </h2>
            <Link href="/explore" className="text-[0.76rem] font-semibold text-violet-300 hover:text-violet-200">
              {t("home.viewAll")} →
            </Link>
          </div>

          {events === null ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <Skeleton className="h-4 flex-1" />
                </div>
              ))}
            </div>
          ) : events.length === 0 ? (
            <p className="py-6 text-center text-[0.82rem] text-slate-400">{t("home.noActivity")}</p>
          ) : (
            <ul className="space-y-1.5">
              {events.slice(0, 9).map((event) => (
                <li key={event.id} className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.04]">
                  <Avatar src={event.actor.avatar_url} name={event.actor.login} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-[0.82rem] text-slate-200">
                      <span className="font-bold text-white">{event.actor.login}</span>
                      <span className="chip chip-violet">{t(eventKey(event.type))}</span>
                      <span className="truncate font-mono text-[0.76rem] text-sky-200" dir="ltr">
                        {event.repo.name}
                      </span>
                    </p>
                    <p className="text-[0.7rem] text-slate-500">{relTime(event.created_at, t)}</p>
                  </div>
                  <Link
                    href={`/repo?owner=${encodeURIComponent(event.repo.name.split("/")[0] ?? "")}&name=${encodeURIComponent(event.repo.name.split("/")[1] ?? "")}`}
                    className="btn btn-sm btn-ghost"
                  >
                    {t("c.open")}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-white">
              <Compass size={16} className="text-violet-300" /> {t("repo.recent")}
            </h2>
            {recent.length === 0 ? (
              <p className="text-[0.8rem] leading-relaxed text-slate-400">{t("repo.recentEmpty")}</p>
            ) : (
              <ul className="space-y-1.5">
                {recent.slice(0, 6).map((item) => (
                  <li key={`${item.owner}/${item.repo}`}>
                    <Link
                      href={`/repo?owner=${encodeURIComponent(item.owner)}&name=${encodeURIComponent(item.repo)}${item.branch ? `&branch=${encodeURIComponent(item.branch)}` : ""}`}
                      className="flex items-center gap-2 rounded-xl px-2 py-2 text-[0.82rem] text-slate-200 transition hover:bg-white/[0.05]"
                    >
                      <BookMarked size={15} className="shrink-0 text-amber-300" />
                      <span className="truncate font-mono" dir="ltr">
                        {item.owner}/{item.repo}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-2 text-base font-bold text-white">{t("home.why")}</h2>
            <ul className="space-y-2 text-[0.8rem] leading-relaxed text-slate-300">
              <li className="flex gap-2">
                <span className="text-violet-300">✦</span> {t("home.feature5")}
              </li>
              <li className="flex gap-2">
                <span className="text-violet-300">✦</span> {t("home.feature6")}
              </li>
              <li className="flex gap-2">
                <span className="text-violet-300">✦</span> {t("home.feature3")}
              </li>
            </ul>
            <Link href="/settings" className="btn btn-sm mt-4 w-full">
              <KeyRound size={14} /> {t("set.authMethods")}
            </Link>
          </section>
        </aside>
      </div>

      <NewRepoDialog open={newRepoOpen} onClose={() => setNewRepoOpen(false)} />
    </div>
  );
}
