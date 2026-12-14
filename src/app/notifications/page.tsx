"use client";

import { Bell, CheckCheck, ExternalLink, KeyRound, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, Button, EmptyState, ErrorState, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { listNotifications, markAllNotificationsRead, markThreadRead } from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { GHNotification } from "@/lib/types";
import { timeAgo } from "@/lib/utils";

const REASON_TONE: Record<string, string> = {
  mention: "accent",
  team_mention: "accent",
  assign: "ok",
  author: "neutral",
  comment: "neutral",
  ci_activity: "warn",
  review_requested: "accent",
  state_change: "neutral",
  subscribed: "outline",
  manual: "outline",
  security_alert: "danger",
  invitation: "ok",
};

export default function NotificationsPage() {
  const { t, lang } = useI18n();
  const token = useApp((s) => s.token);
  const [filter, setFilter] = useState<"unread" | "all">("unread");
  const [reload, setReload] = useState(0);
  const [working, setWorking] = useState(false);

  const query = useAsync(() => listNotifications(filter === "all"), [token, filter, reload], { enabled: Boolean(token) });

  const items = (query.data ?? []).filter((item) => (filter === "unread" ? item.unread : true));

  const markRead = async (item: GHNotification) => {
    try {
      await markThreadRead(item.id);
      setReload((n) => n + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    }
  };

  const markAll = async () => {
    setWorking(true);
    try {
      await markAllNotificationsRead();
      toast.success(t("common.markAllRead"));
      setReload((n) => n + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setWorking(false);
    }
  };

  const openTarget = (item: GHNotification) => {
    const type = item.subject.type.toLowerCase();
    if (type === "issue" || type === "pullrequest") {
      const url = `/repo/issues?o=${encodeURIComponent(item.repository.owner.login)}&r=${encodeURIComponent(item.repository.name)}`;
      window.location.href = url;
    } else {
      window.open(item.subject.url.replace("https://api.github.com/repos", "https://github.com").replace("/pulls/", "/pull/"), "_blank", "noopener");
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

  const scopeError = query.error instanceof Error && /scope|forbidden|not accessible/i.test(query.error.message);

  return (
    <div>
      <PageHeader
        title={t("notif.title")}
        subtitle={`${items.filter((item) => item.unread).length} ${t("common.unread")}`}
        icon={<Bell className="size-5" />}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setReload((n) => n + 1)} loading={query.loading}>
              <RefreshCw className="size-3.5" />
              {t("common.refresh")}
            </Button>
            <Button size="sm" variant="primary" onClick={markAll} loading={working}>
              <CheckCheck className="size-4" />
              {t("common.markAllRead")}
            </Button>
          </>
        }
      />

      <div className="mb-4">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "unread", label: `${t("common.unread")}` },
            { value: "all", label: t("common.all") },
          ]}
        />
      </div>

      {query.loading && !query.data ? (
        <div className="card divide-y divide-line">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="p-4">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/3" />
            </div>
          ))}
        </div>
      ) : query.error ? (
        <div className="space-y-3">
          <ErrorState error={query.error} onRetry={query.refresh} retryLabel={t("common.retry")} />
          {scopeError ? (
            <p className="rounded-xl border border-warn/30 bg-warn/5 p-3 text-xs text-warn">{t("notif.scope")}</p>
          ) : null}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={<Bell className="size-5" />} title={t("notif.empty")} />
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {items.map((item) => (
            <div key={item.id} className={`flex flex-wrap items-start gap-3 p-4 transition-colors hover:bg-elev/40 ${item.unread ? "" : "opacity-70"}`}>
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${item.unread ? "bg-accent" : "bg-line2"}`} />
              <div className="min-w-0 flex-1">
                <button onClick={() => openTarget(item)} className="block max-w-full text-start">
                  <p className="truncate text-sm font-medium text-fg hover:text-accent">{item.subject.title}</p>
                </button>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-faint">
                  <span dir="ltr">{item.repository.full_name}</span>
                  <span>·</span>
                  <Badge tone={REASON_TONE[item.reason] ?? "outline"}>{item.reason.replace(/_/g, " ")}</Badge>
                  <Badge tone="outline">{item.subject.type.replace(/_/g, " ")}</Badge>
                  <span>· {timeAgo(item.updated_at, lang)}</span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button size="xs" variant="ghost" title={t("notif.markRead")} onClick={() => markRead(item)}>
                  <CheckCheck className="size-3.5" />
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  title="Open on GitHub"
                  onClick={() => window.open(item.repository.html_url, "_blank", "noopener")}
                >
                  <ExternalLink className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
