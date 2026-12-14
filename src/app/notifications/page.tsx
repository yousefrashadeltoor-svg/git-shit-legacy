"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, Check, CheckCheck, ExternalLink, Inbox, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button, EmptyState, PageHeader, SignInGate, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type GhNotification,
} from "@/lib/github";
import { errorMessage, relTime } from "@/lib/utils";
import { Avatar } from "@/components/ui";

const TYPE_KEYS: Record<string, string> = {
  Issue: "notif.issue",
  PullRequest: "notif.pr",
  Discussion: "notif.discussion",
  Release: "notif.release",
  Commit: "notif.commit",
  CheckSuite: "notif.check",
};

function webUrl(notification: GhNotification): string {
  const base = `https://github.com/${notification.repository.full_name}`;
  const apiUrl = notification.subject.url ?? "";
  const issue = apiUrl.match(/\/issues\/(\d+)$/);
  if (issue) return `${base}/issues/${issue[1]}`;
  const pull = apiUrl.match(/\/pulls\/(\d+)$/);
  if (pull) return `${base}/pull/${pull[1]}`;
  const commit = apiUrl.match(/\/commits\/([0-9a-f]+)$/);
  if (commit) return `${base}/commit/${commit[1]}`;
  const release = apiUrl.match(/\/releases\/(\d+)$/);
  if (release) return `${base}/releases`;
  const discussion = apiUrl.match(/\/discussions\/(\d+)$/);
  if (discussion) return `${base}/discussions/${discussion[1]}`;
  return base;
}

export default function NotificationsPage() {
  const { t } = useI18n();
  const { token } = useAuth();
  const [items, setItems] = useState<GhNotification[] | null>(null);
  const [filter, setFilter] = useState<"all" | "unread" | "participating">("all");
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setRefreshing(true);
      try {
        const list = await listNotifications(token, {
          all: filter === "all" ? true : filter === "participating" ? true : false,
          participating: filter === "participating",
        });
        setItems(filter === "unread" ? list.filter((item) => item.unread) : list);
      } catch (error) {
        if (!silent) toast.error(t(errorMessage(error)));
        setItems((previous) => previous ?? []);
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [filter, t, token],
  );

  useEffect(() => {
    if (!token) return;
    setItems(null);
    void load();
  }, [token, load]);

  useEffect(() => {
    if (!token) return;
    const timer = window.setInterval(() => void load(true), 60_000);
    return () => window.clearInterval(timer);
  }, [token, load]);

  const unreadCount = useMemo(() => (items ?? []).filter((item) => item.unread).length, [items]);

  const markAll = async () => {
    if (!token) return;
    try {
      await markAllNotificationsRead(token);
      toast.success(t("notif.marked"));
      await load(true);
    } catch (error) {
      toast.error(t(errorMessage(error)));
    }
  };

  const markOne = async (item: GhNotification) => {
    if (!token) return;
    setBusyId(item.id);
    try {
      await markNotificationRead(token, item.id);
      setItems((previous) => (previous ?? []).map((entry) => (entry.id === item.id ? { ...entry, unread: false } : entry)));
    } catch (error) {
      toast.error(t(errorMessage(error)));
    } finally {
      setBusyId(null);
    }
  };

  if (!token) return <SignInGate />;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={t("notif.title")}
        subtitle={t("notif.subtitle")}
        icon={<Bell size={22} />}
        actions={
          <>
            <Button size="sm" variant="primary" onClick={() => void markAll()} disabled={unreadCount === 0}>
              <CheckCheck size={15} /> {t("notif.markAll")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void load()} loading={refreshing}>
              <RefreshCw size={15} />
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: t("c.all") },
            { id: "unread", label: t("notif.unreadOnly") },
            { id: "participating", label: t("notif.participating") },
          ] as const
        ).map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setFilter(option.id)}
            className={`rounded-full border px-3.5 py-1.5 text-[0.78rem] font-semibold transition ${
              filter === option.id
                ? "border-violet-400/50 bg-violet-500/20 text-white"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
            }`}
          >
            {option.label}
          </button>
        ))}
        <span className="ms-auto flex items-center gap-2 text-[0.74rem] text-slate-500">
          {unreadCount > 0 ? <span className="chip chip-rose">{t("notif.unread", { n: unreadCount })}</span> : null}
          {t("notif.autoRefresh")}
        </span>
      </div>

      {items === null ? (
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((index) => (
            <div key={index} className="card flex items-center gap-3 p-4">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Inbox size={24} />} title={t("notif.empty")} description={t("notif.emptyDesc")} />
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className={`card flex flex-wrap items-center gap-3 p-4 transition ${
                item.unread ? "border-violet-400/30 bg-violet-500/[0.06]" : "opacity-80"
              }`}
            >
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.unread ? "bg-gradient-to-br from-violet-400 to-cyan-300" : "bg-white/10"}`} />
              <Avatar src={item.repository.owner.avatar_url} name={item.repository.owner.login} size={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.88rem] font-bold text-white">{item.subject.title}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.72rem] text-slate-400">
                  <span className="truncate font-mono text-sky-200" dir="ltr">
                    {item.repository.full_name}
                  </span>
                  <span className="chip">{t(TYPE_KEYS[item.subject.type] ?? "notif.type")}</span>
                  <span className="chip chip-amber">{item.reason}</span>
                  <span>{relTime(item.updated_at, t)}</span>
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={webUrl(item)}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="btn btn-sm btn-ghost"
                  title={t("c.open")}
                >
                  <ExternalLink size={14} />
                </a>
                {item.unread ? (
                  <Button size="sm" onClick={() => void markOne(item)} loading={busyId === item.id}>
                    <Check size={14} /> {t("notif.markRead")}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 text-center text-[0.74rem] text-slate-500">
        <Link href="/settings" className="text-violet-300 hover:text-violet-200">
          {t("set.title")}
        </Link>
      </p>
    </div>
  );
}
