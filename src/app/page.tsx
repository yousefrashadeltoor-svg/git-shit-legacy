"use client";

import { motion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Clock,
  FileText,
  GitBranch,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { FileIcon } from "@/components/FileIcon";
import { Badge, Button, EmptyState, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { getUserEvents, listUserRepos } from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { GHEvent, GHRepo } from "@/lib/types";
import { compactNumber, formatDate, langColor, repoUrl, timeAgo } from "@/lib/utils";

function RepoCard({ repo, lang }: { repo: GHRepo; lang: "en" | "ar" }) {
  const { t } = useI18n();
  return (
    <Link
      href={`/repo?o=${encodeURIComponent(repo.owner.login)}&r=${encodeURIComponent(repo.name)}`}
      className="card card-hover flex flex-col p-4"
    >
      <div className="flex items-start gap-2">
        <FileIcon path="README.md" size={18} />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg" dir="ltr">
          {repo.name}
        </span>
        <Badge tone={repo.private ? "warn" : "accent"}>
          {repo.private ? <Lock className="size-3" /> : null}
          {repo.private ? t("common.private") : t("common.public")}
        </Badge>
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
        <span className="flex items-center gap-1">
          <Clock className="size-3" /> {timeAgo(repo.pushed_at ?? repo.updated_at, lang)}
        </span>
      </div>
    </Link>
  );
}

function describeEvent(event: GHEvent, lang: "en" | "ar"): string {
  const repo = event.repo.name;
  const payload = event.payload as { ref_type?: string; action?: string; commits?: unknown[]; ref?: string };
  switch (event.type) {
    case "PushEvent":
      return `${lang === "ar" ? "دفع" : "Pushed"} ${payload.commits?.length ?? 1} ${lang === "ar" ? "التزام إلى" : "commit(s) to"} ${repo}`;
    case "CreateEvent":
      return `${lang === "ar" ? "أنشأ" : "Created"} ${payload.ref_type ?? "repository"} ${payload.ref ?? repo}`;
    case "IssuesEvent":
      return `${payload.action ?? "updated"} ${lang === "ar" ? "مشكلة في" : "an issue in"} ${repo}`;
    case "WatchEvent":
      return `${lang === "ar" ? "ميّز بنجمة" : "Starred"} ${repo}`;
    case "ForkEvent":
      return `${lang === "ar" ? "تفرّع من" : "Forked"} ${repo}`;
    case "PullRequestEvent":
      return `${payload.action ?? "updated"} ${lang === "ar" ? "طلب دمج في" : "a pull request in"} ${repo}`;
    case "DeleteEvent":
      return `${lang === "ar" ? "حذف" : "Deleted"} ${payload.ref_type ?? "branch"} ${payload.ref ?? ""} ${lang === "ar" ? "من" : "from"} ${repo}`;
    default:
      return `${event.type.replace("Event", "")} · ${repo}`;
  }
}

const FEATURES = [
  { icon: <Upload className="size-5" />, title: "home.f1", desc: "home.f1d", span: "sm:col-span-2" },
  { icon: <Sparkles className="size-5" />, title: "home.f2", desc: "home.f2d" },
  { icon: <FileText className="size-5" />, title: "home.f3", desc: "home.f3d" },
  { icon: <Star className="size-5" />, title: "home.f4", desc: "home.f4d" },
  { icon: <GitBranch className="size-5" />, title: "home.f5", desc: "home.f5d", span: "sm:col-span-2" },
  { icon: <Bell className="size-5" />, title: "home.f6", desc: "home.f6d" },
];

export default function HomePage() {
  const { t, lang } = useI18n();
  const token = useApp((s) => s.token);
  const user = useApp((s) => s.user);
  const recents = useApp((s) => s.recents);
  const rate = useApp((s) => s.rate);

  const reposQuery = useAsync<GHRepo[]>(() => listUserRepos(), [token], { enabled: Boolean(token) });
  const eventsQuery = useAsync<GHEvent[]>(() => (user ? getUserEvents(user.login) : Promise.resolve([])), [user?.login, token], {
    enabled: Boolean(token && user),
  });

  const stats = useMemo(() => {
    const repos = reposQuery.data ?? [];
    return {
      repos: repos.length,
      stars: repos.reduce((sum, r) => sum + r.stargazers_count, 0),
      forks: repos.reduce((sum, r) => sum + r.forks_count, 0),
      privateRepos: repos.filter((r) => r.private).length,
    };
  }, [reposQuery.data]);

  if (!token || !user) {
    return (
      <div>
        <section className="relative overflow-hidden rounded-3xl border border-line bg-surface/60 px-5 py-12 sm:px-10 sm:py-16">
          <div className="absolute inset-0 -z-10 grid-bg opacity-70" />
          <div className="mx-auto max-w-3xl text-center">
            <motion.span
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold text-accent"
            >
              <Zap className="size-3.5" />
              {t("home.hero.badge")}
            </motion.span>
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-fg sm:text-6xl"
            >
              Git <span className="text-gradient">Shit</span>
              <span className="mt-2 block text-lg font-semibold text-muted sm:text-2xl">{t("home.hero.title")}</span>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-muted sm:text-base"
            >
              {t("app.sub")}
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="mt-7 flex flex-wrap items-center justify-center gap-3"
            >
              <Link href="/login">
                <Button variant="primary" size="lg">
                  <KeyRound className="size-4" />
                  {t("home.hero.cta")}
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
              <Link href="/workspace">
                <Button variant="secondary" size="lg">
                  {t("home.hero.secondary")}
                </Button>
              </Link>
            </motion.div>
            <p className="mt-4 text-[11px] text-faint">{t("auth.localNote")}</p>
          </div>

          <div className="mx-auto mt-12 grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: t("auth.pat"), icon: <KeyRound className="size-4" />, href: "/login" },
              { label: t("auth.oauth"), icon: <ShieldCheck className="size-4" />, href: "/login" },
              { label: t("auth.device"), icon: <Zap className="size-4" />, href: "/login" },
              { label: t("auth.hosted"), icon: <Sparkles className="size-4" />, href: "/login" },
            ].map((item, index) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + index * 0.05 }}
              >
                <Link href={item.href} className="card card-hover flex items-center gap-2.5 p-3.5">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-accent/10 text-accent">{item.icon}</span>
                  <span className="text-xs font-semibold text-fg">{item.label}</span>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ delay: index * 0.04 }}
              className={`card p-5 ${feature.span ?? ""}`}
            >
              <span className="flex size-11 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--gs-accent),var(--gs-accent2))] text-white shadow-lg shadow-accent/20">
                {feature.icon}
              </span>
              <h3 className="mt-4 text-base font-semibold text-fg">{t(feature.title)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{t(feature.desc)}</p>
            </motion.div>
          ))}
        </section>

        <section className="mt-10 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <span className="size-2.5 rounded-full bg-danger/70" />
              <span className="size-2.5 rounded-full bg-warn/70" />
              <span className="size-2.5 rounded-full bg-ok/70" />
              <span className="ms-2 text-[11px] text-faint" dir="ltr">
                src/lib/github.ts — Git Shit editor
              </span>
            </div>
            <div className="flex" dir="ltr">
              <div className="w-40 shrink-0 space-y-2 border-e border-line bg-elev/30 p-3">
                {["src/app/page.tsx", "src/lib/github.ts", "README.md", "public/logo.svg", "package.json"].map((path) => (
                  <div key={path} className="flex items-center gap-1.5 truncate text-[10px] text-muted">
                    <FileIcon path={path} size={13} />
                    <span className="truncate">{path.split("/").pop()}</span>
                  </div>
                ))}
              </div>
              <div className="flex-1 space-y-1.5 p-4">
                {[80, 55, 68, 42, 90, 60, 74, 38, 66, 52].map((width, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <span className="w-4 text-end text-[10px] text-faint">{index + 1}</span>
                    <span
                      className="h-2.5 rounded-full"
                      style={{
                        width: `${width}%`,
                        background:
                          index % 3 === 0
                            ? "linear-gradient(90deg,var(--gs-accent),var(--gs-accent2))"
                            : "var(--gs-line)",
                        opacity: 0.85,
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="card space-y-3 p-5">
            <h3 className="text-sm font-semibold text-fg">{t("common.auth")}</h3>
            <p className="text-xs leading-relaxed text-muted">{t("auth.subtitle")}</p>
            <ul className="space-y-2.5">
              {["auth.pat", "auth.oauth", "auth.device", "auth.hosted"].map((key) => (
                <li key={key} className="flex items-center gap-2 text-xs text-muted">
                  <span className="flex size-5 items-center justify-center rounded-full bg-ok/15 text-ok">
                    <Sparkles className="size-3" />
                  </span>
                  {t(key)}
                </li>
              ))}
            </ul>
            <Link href="/login" className="block">
              <Button variant="primary" className="w-full">
                {t("common.signIn")}
                <ArrowRight className="size-4" />
              </Button>
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const rateText = rate ? `${rate.remaining}/${rate.limit}` : "—";

  return (
    <div>
      <PageHeader
        title={`${t("home.hello")}, ${user.name?.split(" ")[0] ?? user.login}`}
        subtitle={t("home.dashboard")}
        icon={<Zap className="size-5" />}
        actions={
          <>
            <Link href="/repos">
              <Button variant="primary" size="sm">
                {t("common.newRepository")}
              </Button>
            </Link>
            <Link href="/workspace">
              <Button variant="secondary" size="sm">
                {t("editor.title")}
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: t("common.repositories"), value: compactNumber(stats.repos, lang), icon: <GitBranch className="size-4" /> },
          { label: t("common.stars"), value: compactNumber(stats.stars, lang), icon: <Star className="size-4" /> },
          { label: t("common.followers"), value: compactNumber(user.followers, lang), icon: <Sparkles className="size-4" /> },
          { label: t("common.rateLimit"), value: rateText, icon: <ShieldCheck className="size-4" /> },
        ].map((item) => (
          <div key={item.label} className="card flex items-center gap-3 p-4">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-accent/10 text-accent">{item.icon}</span>
            <div>
              <p className="text-lg font-bold leading-none text-fg">{item.value}</p>
              <p className="mt-1 text-[11px] text-muted">{item.label}</p>
            </div>
          </div>
        ))}
      </div>

      {recents.length ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-muted">{t("home.recent")}</h2>
          <div className="flex flex-wrap gap-2">
            {recents.map((recent) => (
              <Link
                key={`${recent.owner}/${recent.name}`}
                href={repoUrl(recent.owner, recent.name)}
                className="card card-hover flex items-center gap-2 px-3 py-2 text-xs font-medium text-fg"
              >
                <FileIcon path="README.md" size={15} />
                <span dir="ltr">
                  {recent.owner}/{recent.name}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-muted">{t("home.yourRepos")}</h2>
            <Link href="/repos" className="text-xs font-medium text-accent hover:underline">
              {t("common.showMore")}
            </Link>
          </div>
          {reposQuery.loading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
          ) : reposQuery.error ? (
            <ErrorState error={reposQuery.error} onRetry={reposQuery.refresh} retryLabel={t("common.retry")} />
          ) : (reposQuery.data ?? []).length === 0 ? (
            <EmptyState icon={<GitBranch className="size-5" />} title={t("home.noRepos")} description={t("repos.empty.desc")} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {(reposQuery.data ?? []).slice(0, 6).map((repo) => (
                <RepoCard key={repo.id} repo={repo} lang={lang} />
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold text-muted">{t("home.activity")}</h2>
          <div className="card divide-y divide-line">
            {eventsQuery.loading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-8" />
                ))}
              </div>
            ) : (eventsQuery.data ?? []).length === 0 ? (
              <p className="p-5 text-center text-xs text-faint">{t("profile.noActivity")}</p>
            ) : (
              (eventsQuery.data ?? []).slice(0, 12).map((event) => (
                <div key={event.id} className="flex items-start gap-2.5 p-3.5">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-elev text-accent">
                    <GitBranch className="size-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs leading-relaxed text-muted">{describeEvent(event, lang)}</p>
                    <p className="mt-0.5 text-[10px] text-faint">{timeAgo(event.created_at, lang)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
      <p className="mt-8 text-center text-[11px] text-faint">
        {user.login} · {t("profile.joined")} {formatDate(user.created_at, lang)}
      </p>
    </div>
  );
}
