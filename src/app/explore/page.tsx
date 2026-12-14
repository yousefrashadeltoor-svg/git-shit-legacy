"use client";

import { Code2, GitBranch, Globe, Search, Star, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FileIcon } from "@/components/FileIcon";
import { Badge, EmptyState, ErrorState, Input, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { searchCode, searchRepos, searchUsers } from "@/lib/github";
import { useAsync, useDebounced } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { GHRepo, GHUser } from "@/lib/types";
import { compactNumber, langColor, repoUrl, timeAgo } from "@/lib/utils";

type Tab = "repos" | "users" | "code";

const SUGGESTIONS = ["react", "next.js", "tailwindcss", "language:rust stars:>5000", "machine learning", "awesome list"];

export default function ExplorePage() {
  const { t, lang } = useI18n();
  const token = useApp((s) => s.token);
  const [tab, setTab] = useState<Tab>("repos");
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 450);

  const enabled = debounced.length > 1;

  const reposQuery = useAsync(
    () => searchRepos(debounced),
    [debounced, token],
    { enabled: enabled && tab === "repos" },
  );
  const usersQuery = useAsync(() => searchUsers(debounced), [debounced, token], { enabled: enabled && tab === "users" });
  const codeQuery = useAsync(() => searchCode(debounced), [debounced, token], {
    enabled: enabled && tab === "code" && Boolean(token),
  });

  return (
    <div>
      <PageHeader title={t("explore.title")} subtitle={t("explore.hint")} icon={<Globe className="size-5" />} />

      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-faint" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("explore.placeholder")}
            className="ps-9"
            autoFocus
          />
        </div>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "repos", label: t("explore.repos") },
            { value: "users", label: t("explore.users") },
            { value: "code", label: t("explore.code") },
          ]}
        />
      </div>

      {!query.trim() ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((item) => (
              <button
                key={item}
                onClick={() => setQuery(item)}
                className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/40 hover:text-fg"
              >
                {item}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { icon: <GitBranch className="size-5" />, title: t("explore.repos"), desc: t("home.f1d") },
              { icon: <Users className="size-5" />, title: t("explore.users"), desc: t("profile.stats") },
              { icon: <Code2 className="size-5" />, title: t("explore.code"), desc: t("home.f2d") },
            ].map((item) => (
              <div key={item.title} className="card p-4">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-accent/10 text-accent">{item.icon}</span>
                <p className="mt-3 text-sm font-semibold text-fg">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      ) : tab === "repos" ? (
        reposQuery.error ? (
          <ErrorState error={reposQuery.error} onRetry={reposQuery.refresh} />
        ) : reposQuery.loading ? (
          <GridSkeleton />
        ) : (reposQuery.data?.items ?? []).length === 0 ? (
          <EmptyState icon={<Search className="size-5" />} title={t("common.empty")} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(reposQuery.data?.items ?? []).map((repo: GHRepo) => (
              <div key={repo.id} className="card card-hover p-4">
                <div className="flex items-start gap-2">
                  <FileIcon path="README.md" size={18} />
                  <Link
                    href={repoUrl(repo.owner.login, repo.name)}
                    className="min-w-0 flex-1 truncate text-sm font-semibold text-fg hover:text-accent"
                    dir="ltr"
                  >
                    {repo.full_name}
                  </Link>
                  <Badge tone="accent">
                    <Star className="size-3" /> {compactNumber(repo.stargazers_count, lang)}
                  </Badge>
                </div>
                <p className="mt-2 line-clamp-2 min-h-9 text-xs leading-relaxed text-muted">{repo.description || t("common.noDescription")}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-faint">
                  {repo.language ? (
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 rounded-full" style={{ background: langColor(repo.language) }} />
                      {repo.language}
                    </span>
                  ) : null}
                  <span>{timeAgo(repo.updated_at, lang)}</span>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === "users" ? (
        usersQuery.error ? (
          <ErrorState error={usersQuery.error} onRetry={usersQuery.refresh} />
        ) : usersQuery.loading ? (
          <GridSkeleton />
        ) : (usersQuery.data?.items ?? []).length === 0 ? (
          <EmptyState icon={<Users className="size-5" />} title={t("common.empty")} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(usersQuery.data?.items ?? []).map((user: GHUser) => (
              <Link key={user.id} href={`/profile?u=${encodeURIComponent(user.login)}`} className="card card-hover flex items-center gap-3 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={user.avatar_url} alt={user.login} className="size-12 rounded-2xl object-cover" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-fg" dir="ltr">
                    {user.login}
                  </p>
                  <p className="truncate text-[11px] text-muted">{user.type ?? "User"}</p>
                </div>
              </Link>
            ))}
          </div>
        )
      ) : !token ? (
        <EmptyState icon={<Code2 className="size-5" />} title={t("explore.codeNeedsAuth")} />
      ) : codeQuery.error ? (
        <ErrorState error={codeQuery.error} onRetry={codeQuery.refresh} />
      ) : codeQuery.loading ? (
        <GridSkeleton />
      ) : (codeQuery.data?.items ?? []).length === 0 ? (
        <EmptyState icon={<Code2 className="size-5" />} title={t("common.empty")} />
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {(codeQuery.data?.items ?? []).map((item) => (
            <a
              key={`${item.repository.full_name}/${item.path}`}
              href={item.html_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 p-3.5 transition-colors hover:bg-elev/40"
            >
              <FileIcon path={item.path} size={18} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-fg" dir="ltr">
                  {item.repository.full_name}/{item.path}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-faint">{item.repository.description}</p>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {Array.from({ length: 6 }).map((_, index) => (
        <Skeleton key={index} className="h-28" />
      ))}
    </div>
  );
}
