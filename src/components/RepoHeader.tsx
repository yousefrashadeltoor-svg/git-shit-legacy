"use client";

import { ExternalLink, GitBranch, Lock, Star, Globe } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { isStarred, starRepo, unstarRepo } from "@/lib/github";
import { useI18n } from "@/lib/i18n";
import { cn, compactNumber, repoUrl } from "@/lib/utils";
import type { GHRepo } from "@/lib/types";
import { FileIcon } from "./FileIcon";
import { Badge, Button, CopyButton } from "./ui";

export type RepoTab = "code" | "editor" | "issues" | "settings";

export function RepoHeader({
  owner,
  repo,
  info,
  tab,
  toolbar,
}: {
  owner: string;
  repo: string;
  info: GHRepo;
  tab: RepoTab;
  toolbar?: ReactNode;
}) {
  const { t, lang } = useI18n();
  const [starred, setStarred] = useState(false);
  const [stars, setStars] = useState(info.stargazers_count);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStars(info.stargazers_count);
  }, [info.stargazers_count, info.full_name]);

  useEffect(() => {
    let alive = true;
    isStarred(owner, repo)
      .then((value) => {
        if (alive) setStarred(value);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [owner, repo]);

  const toggleStar = async () => {
    setBusy(true);
    try {
      if (starred) {
        await unstarRepo(owner, repo);
        setStarred(false);
        setStars((s) => Math.max(0, s - 1));
      } else {
        await starRepo(owner, repo);
        setStarred(true);
        setStars((s) => s + 1);
        toast.success(t("repo.starred"));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  const base = `o=${encodeURIComponent(owner)}&r=${encodeURIComponent(repo)}`;
  const tabs: { key: RepoTab; label: string; href: string; icon: ReactNode }[] = [
    { key: "code", label: t("repo.code"), href: `/repo?${base}`, icon: <span className="size-4">⌗</span> },
    { key: "editor", label: t("repo.editor"), href: `/repo/editor?${base}`, icon: <span className="size-4">✎</span> },
    { key: "issues", label: t("common.issues"), href: `/repo/issues?${base}`, icon: <span className="size-4">◎</span> },
    { key: "settings", label: t("common.settings"), href: `/repo/settings?${base}`, icon: <span className="size-4">⚙</span> },
  ];

  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface">
            <FileIcon path="README.md" size={22} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/repo?${base}`} className="truncate text-xl font-bold tracking-tight text-fg hover:text-accent">
                {repo}
              </Link>
              <Badge tone={info.private ? "warn" : "accent"}>
                {info.private ? <Lock className="size-3" /> : <Globe className="size-3" />}
                {info.private ? t("common.private") : t("common.public")}
              </Badge>
              {info.archived ? <Badge tone="danger">{t("common.archived")}</Badge> : null}
              {info.fork ? <Badge tone="outline">{t("common.fork")}</Badge> : null}
            </div>
            <p className="mt-0.5 text-xs text-muted" dir="ltr">
              {owner} / {repo}
            </p>
            {info.description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{info.description}</p> : null}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-faint">
              {info.language ? (
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-accent2" />
                  {info.language}
                </span>
              ) : null}
              <span>
                {info.forks_count} {t("common.forks")}
              </span>
              <span>
                {info.open_issues_count} {t("common.issues")}
              </span>
              {info.license?.name ? <span>{info.license.name}</span> : null}
              {info.homepage ? (
                <a href={info.homepage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                  <ExternalLink className="size-3" />
                  {info.homepage.replace(/^https?:\/\//, "")}
                </a>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={starred ? "subtle" : "secondary"} onClick={toggleStar} loading={busy}>
            <Star className={cn("size-3.5", starred && "fill-warn text-warn")} />
            {starred ? t("repo.unstar") : t("repo.star")}
            <span className="ms-1 rounded-full bg-elev px-1.5 text-[10px]">{compactNumber(stars, lang)}</span>
          </Button>
          <CopyButton size="sm" text={`https://github.com/${owner}/${repo}`} label="URL" />
          <a
            href={`https://github.com/${owner}/${repo}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-muted transition-colors hover:border-line2 hover:text-fg"
          >
            <GitBranch className="size-3.5" />
            GitHub
          </a>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div className="hide-scroll flex items-center gap-1 overflow-x-auto">
          {tabs.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={cn(
                "relative flex items-center gap-2 whitespace-nowrap rounded-t-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                tab === item.key ? "text-fg" : "text-muted hover:text-fg",
              )}
            >
              {item.label}
              {tab === item.key ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" /> : null}
            </Link>
          ))}
        </div>
        {toolbar ? <div className="flex flex-wrap items-center gap-2 pb-2">{toolbar}</div> : null}
      </div>
    </div>
  );
}

export function repoHref(owner: string, name: string) {
  return repoUrl(owner, name);
}
