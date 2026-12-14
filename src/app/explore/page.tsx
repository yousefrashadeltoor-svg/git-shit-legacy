"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Compass, GitFork, Search, Star, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Avatar, Button, EmptyState, Input, PageHeader, SignInGate, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  listStarred,
  searchRepos,
  searchUsers,
  setStarred,
  type GhRepo,
  type GhUser,
} from "@/lib/github";
import { errorMessage, readQuery, relTime } from "@/lib/utils";

type Tab = "repos" | "users" | "stars";

export default function ExplorePage() {
  const { t } = useI18n();
  const { token, user } = useAuth();
  const [tab, setTab] = useState<Tab>("repos");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [repos, setRepos] = useState<GhRepo[] | null>(null);
  const [users, setUsers] = useState<GhUser[] | null>(null);
  const [starredRepos, setStarredRepos] = useState<GhRepo[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [starBusy, setStarBusy] = useState<string | null>(null);
  const [starredSet, setStarredSet] = useState<Set<string>>(new Set());

  const runRepos = useCallback(
    async (term: string, nextPage: number) => {
      if (!token) return;
      setLoading(true);
      try {
        const result = await searchRepos(token, term, nextPage);
        setTotal(result.total_count);
        setRepos((previous) => (nextPage === 1 ? result.items : [...(previous ?? []), ...result.items]));
      } catch (error) {
        toast.error(t(errorMessage(error)));
        if (nextPage === 1) setRepos([]);
      } finally {
        setLoading(false);
      }
    },
    [t, token],
  );

  const runUsers = useCallback(
    async (term: string, nextPage: number) => {
      if (!token) return;
      setLoading(true);
      try {
        const result = await searchUsers(token, term, nextPage);
        setTotal(result.total_count);
        setUsers((previous) => (nextPage === 1 ? result.items : [...(previous ?? []), ...result.items]));
      } catch (error) {
        toast.error(t(errorMessage(error)));
        if (nextPage === 1) setUsers([]);
      } finally {
        setLoading(false);
      }
    },
    [t, token],
  );

  const loadStarred = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const list = await listStarred(token, 1);
      setStarredRepos(list);
      setStarredSet(new Set(list.map((repo) => repo.full_name)));
      setTotal(list.length);
    } catch (error) {
      toast.error(t(errorMessage(error)));
      setStarredRepos([]);
    } finally {
      setLoading(false);
    }
  }, [t, token]);

  const submitSearch = (term: string, nextPage = 1) => {
    const value = term.trim();
    setPage(nextPage);
    if (tab === "repos") void runRepos(value || `user:${user?.login ?? ""}`, nextPage);
    else if (tab === "users") void runUsers(value, nextPage);
  };

  useEffect(() => {
    const initial = readQuery().get("q") ?? "";
    setQuery(initial);
    if (token && user) {
      if (initial) void runRepos(initial, 1);
      else void runRepos(`user:${user.login}`, 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (tab === "stars" && starredRepos === null) void loadStarred();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const loadMore = () => {
    const next = page + 1;
    if (tab === "repos") void runRepos(query.trim() || `user:${user?.login ?? ""}`, next);
    if (tab === "users") void runUsers(query.trim(), next);
    setPage(next);
  };

  const toggleStar = async (repo: GhRepo) => {
    if (!token) return;
    const key = repo.full_name;
    const already = starredSet.has(key);
    setStarBusy(key);
    try {
      await setStarred(token, repo.owner.login, repo.name, !already);
      setStarredSet((previous) => {
        const next = new Set(previous);
        if (already) next.delete(key);
        else next.add(key);
        return next;
      });
      if (tab === "stars" && already) {
        setStarredRepos((previous) => (previous ?? []).filter((item) => item.full_name !== key));
      }
      toast.success(t(already ? "repos.unstarred" : "repos.starred"));
    } catch (error) {
      toast.error(t(errorMessage(error)));
    } finally {
      setStarBusy(null);
    }
  };

  const onSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    submitSearch(query, 1);
  };

  if (!token) return <SignInGate />;

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "repos", label: t("explore.repos") },
    { id: "users", label: t("explore.users") },
    { id: "stars", label: t("explore.stars") },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("explore.title")} subtitle={t("explore.subtitle")} icon={<Compass size={22} />} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              if (item.id === "stars") void loadStarred();
              else if (item.id === "users") submitSearch(query, 1);
              else submitSearch(query, 1);
            }}
            className={`rounded-full border px-4 py-1.5 text-[0.8rem] font-semibold transition ${
              tab === item.id
                ? "border-violet-400/50 bg-violet-500/20 text-white"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab !== "stars" ? (
        <form onSubmit={onSearchSubmit} className="mb-2 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-500" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tab === "users" ? t("explore.searchUsers") : t("explore.searchRepos")}
              className="ps-9"
              dir="ltr"
            />
          </div>
          <Button type="submit" variant="primary" loading={loading}>
            <Search size={15} /> {t("c.search")}
          </Button>
        </form>
      ) : null}
      {tab === "repos" ? <p className="mb-4 text-[0.74rem] text-slate-500">{t("explore.repoSearchHint")}</p> : null}

      {loading && ((tab === "repos" && !repos) || (tab === "users" && !users) || (tab === "stars" && !starredRepos)) ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="card space-y-2 p-5">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : tab === "users" ? (
        users && users.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {users.map((item) => (
              <li key={item.id} className="card card-hover flex items-center gap-3 p-4">
                <Avatar src={item.avatar_url} name={item.login} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.9rem] font-bold text-white" dir="ltr">
                    {item.login}
                  </p>
                  <a
                    href={item.html_url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-[0.74rem] text-violet-300 hover:text-violet-200"
                  >
                    {t("profile.viewOnGithub")}
                  </a>
                </div>
                <UserRound size={18} className="text-slate-500" />
              </li>
            ))}
          </ul>
        ) : (
          <div className="card">
            <EmptyState icon={<UserRound size={24} />} title={users ? t("explore.noResults") : t("explore.prompt")} />
          </div>
        )
      ) : (
        (() => {
          const list = tab === "stars" ? starredRepos : repos;
          if (!list || list.length === 0) {
            return (
              <div className="card">
                <EmptyState
                  icon={<Compass size={24} />}
                  title={tab === "stars" ? t("explore.noStars") : list ? t("explore.noResults") : t("explore.prompt")}
                  description={tab === "stars" ? t("explore.repoSearchHint") : undefined}
                />
              </div>
            );
          }
          return (
            <>
              <p className="mb-3 text-[0.76rem] text-slate-400">{t("explore.results", { n: total })}</p>
              <ul className="space-y-3">
                {list.map((repo) => (
                  <li key={`${repo.id}-${repo.full_name}`} className="card card-hover p-5">
                    <div className="flex items-start gap-3">
                      <Avatar src={repo.owner?.avatar_url} name={repo.owner?.login} size={38} />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/repo?owner=${encodeURIComponent(repo.owner.login)}&name=${encodeURIComponent(repo.name)}`}
                          className="block truncate text-[0.95rem] font-bold text-white transition hover:text-violet-200"
                          dir="ltr"
                        >
                          {repo.full_name}
                        </Link>
                        <p className="mt-1 line-clamp-2 text-[0.8rem] leading-relaxed text-slate-300">{repo.description || "—"}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[0.74rem] text-slate-400">
                          {repo.language ? <span>{repo.language}</span> : null}
                          <span className="flex items-center gap-1">
                            <Star size={12} /> {repo.stargazers_count}
                          </span>
                          <span className="flex items-center gap-1">
                            <GitFork size={12} /> {repo.forks_count}
                          </span>
                          <span>{relTime(repo.updated_at, t)}</span>
                          {repo.topics?.slice(0, 3).map((topic) => (
                            <span key={topic} className="chip chip-violet">
                              #{topic}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <Button
                          size="sm"
                          variant={starredSet.has(repo.full_name) ? "primary" : "default"}
                          loading={starBusy === repo.full_name}
                          onClick={() => void toggleStar(repo)}
                        >
                          <Star size={14} /> {starredSet.has(repo.full_name) ? t("repos.unstar") : t("repos.star")}
                        </Button>
                        <Link
                          href={`/code?owner=${encodeURIComponent(repo.owner.login)}&name=${encodeURIComponent(repo.name)}`}
                          className="btn btn-sm btn-ghost"
                        >
                          {t("home.openRepoEditor")}
                        </Link>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {tab !== "stars" && list.length < total && list.length >= 24 ? (
                <div className="mt-5 flex justify-center">
                  <Button onClick={loadMore} loading={loading}>
                    {t("explore.loadMore")}
                  </Button>
                </div>
              ) : null}
            </>
          );
        })()
      )}
    </div>
  );
}
