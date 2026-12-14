"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, CircleDot, GitBranch, KeyRound, MessageSquare, Plus, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { Markdown } from "@/components/Markdown";
import { RepoHeader } from "@/components/RepoHeader";
import { Badge, Button, EmptyState, ErrorState, Field, Input, Modal, Segmented, Skeleton, SpinnerBlock, Textarea } from "@/components/ui";
import {
  addIssueComment,
  createIssue,
  getIssue,
  getRepo,
  listIssueComments,
  listIssues,
  listLabels,
  patchIssue,
} from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { GHIssue, GHLabel } from "@/lib/types";
import { formatDate, timeAgo } from "@/lib/utils";

export default function IssuesPage() {
  return (
    <Suspense fallback={<SpinnerBlock />}>
      <IssuesInner />
    </Suspense>
  );
}

function labelStyle(label: GHLabel | string) {
  if (typeof label === "string") return { name: label, color: "8b95ad" };
  return { name: label.name, color: label.color || "8b95ad" };
}

function IssuesInner() {
  const sp = useSearchParams();
  const { t, lang } = useI18n();
  const token = useApp((s) => s.token);
  const owner = sp.get("o") ?? "";
  const repoName = sp.get("r") ?? "";

  const [state, setState] = useState<"open" | "closed" | "all">("open");
  const [kind, setKind] = useState<"all" | "issues" | "prs">("all");
  const [selected, setSelected] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pickedLabels, setPickedLabels] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [working, setWorking] = useState(false);

  const ctx = useAsync(() => getRepo(owner, repoName), [owner, repoName, token], { enabled: Boolean(owner && repoName && token) });
  const issues = useAsync(() => listIssues(owner, repoName, state), [owner, repoName, state, reload, token], {
    enabled: Boolean(owner && repoName && token),
  });
  const labels = useAsync(() => listLabels(owner, repoName), [owner, repoName, token], { enabled: Boolean(owner && repoName && token) });
  const detail = useAsync(async () => {
    if (!selected) return null;
    const [issue, comments] = await Promise.all([getIssue(owner, repoName, selected), listIssueComments(owner, repoName, selected)]);
    return { issue, comments };
  }, [selected, owner, repoName, reload, token], { enabled: Boolean(selected && owner && repoName && token) });

  useEffect(() => {
    setComment("");
  }, [selected]);

  const visible = (issues.data ?? []).filter((issue) => {
    if (kind === "issues") return !issue.pull_request;
    if (kind === "prs") return Boolean(issue.pull_request);
    return true;
  });

  const submitIssue = async () => {
    if (!title.trim()) return;
    setWorking(true);
    try {
      const created = await createIssue(owner, repoName, {
        title: title.trim(),
        body: body.trim() || undefined,
        labels: pickedLabels.length ? pickedLabels : undefined,
      });
      toast.success(`#${created.number} ${created.title}`);
      setComposerOpen(false);
      setTitle("");
      setBody("");
      setPickedLabels([]);
      setReload((n) => n + 1);
      setSelected(created.number);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setWorking(false);
    }
  };

  const toggleState = async (issue: GHIssue) => {
    setWorking(true);
    try {
      await patchIssue(owner, repoName, issue.number, { state: issue.state === "open" ? "closed" : "open" });
      toast.success(issue.state === "open" ? t("issues.close") : t("issues.reopen"));
      setReload((n) => n + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setWorking(false);
    }
  };

  const sendComment = async () => {
    if (!selected) return;
    const issue = detail.data?.issue;
    const isPr = Boolean(issue?.pull_request);
    setWorking(true);
    try {
      await addIssueComment(owner, repoName, selected, comment.trim());
      setComment("");
      setReload((n) => n + 1);
      toast.success(t("issues.comment"));
    } catch (error) {
      const message = error instanceof Error ? error.message : t("common.error");
      toast.error(isPr ? `${message} — GitHub does not expose PR comments on this endpoint.` : message);
    } finally {
      setWorking(false);
    }
  };

  if (!token) {
    return (
      <EmptyState
        icon={<KeyRound className="size-5" />}
        title={t("common.authRequired")}
        action={
          <Link href="/login">
            <Button variant="primary">{t("common.signIn")}</Button>
          </Link>
        }
      />
    );
  }

  if (!owner || !repoName) return <EmptyState icon={<GitBranch className="size-5" />} title={t("repos.title")} />;
  if (ctx.error) return <ErrorState error={ctx.error} onRetry={ctx.refresh} />;
  if (!ctx.data) return <Skeleton className="h-64" />;

  const issue = detail.data?.issue;

  return (
    <div>
      <RepoHeader owner={owner} repo={repoName} info={ctx.data} tab="issues" />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <section className={selected ? "hidden lg:block" : ""}>
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <Segmented
                value={state}
                onChange={setState}
                options={[
                  { value: "open", label: t("issues.open") },
                  { value: "closed", label: t("issues.closed") },
                  { value: "all", label: t("issues.all") },
                ]}
              />
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value as typeof kind)}
                className="h-9 rounded-xl border border-line bg-elev px-2 text-xs text-fg"
              >
                <option value="all">{t("common.all")}</option>
                <option value="issues">{t("common.issues")}</option>
                <option value="prs">{t("common.pullRequests")}</option>
              </select>
              <Button size="sm" variant="ghost" onClick={() => setReload((n) => n + 1)} loading={issues.loading}>
                <RefreshCw className="size-3.5" />
              </Button>
              <Button size="sm" variant="primary" className="ms-auto" onClick={() => setComposerOpen(true)}>
                <Plus className="size-4" />
                {t("issues.new")}
              </Button>
            </div>

            {issues.loading && !issues.data ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-12" />
                ))}
              </div>
            ) : issues.error ? (
              <ErrorState error={issues.error} onRetry={issues.refresh} />
            ) : visible.length === 0 ? (
              <EmptyState icon={<CircleDot className="size-5" />} title={t("issues.none")} />
            ) : (
              <ul className="divide-y divide-line">
                {visible.map((item) => {
                  const isPr = Boolean(item.pull_request);
                  return (
                    <li key={item.id}>
                      <button
                        onClick={() => setSelected(item.number)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-elev/50 ${
                          selected === item.number ? "bg-accent/10" : ""
                        }`}
                      >
                        <span className={`mt-0.5 ${item.state === "open" ? "text-ok" : "text-faint"}`}>
                          {isPr ? <GitBranch className="size-4" /> : <CircleDot className="size-4" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-fg">{item.title}</span>
                            {item.labels.map((label, index) => {
                              const style = labelStyle(label);
                              return (
                                <span
                                  key={index}
                                  className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                                  style={{ background: `#${style.color}22`, color: `#${style.color}`, border: `1px solid #${style.color}55` }}
                                >
                                  {style.name}
                                </span>
                              );
                            })}
                          </span>
                          <span className="mt-1 block text-[11px] text-faint">
                            #{item.number} · {item.user?.login} · {timeAgo(item.updated_at, lang)}
                            {item.comments ? ` · ${item.comments} ${t("issues.comment")}` : ""}
                          </span>
                        </span>
                        {isPr ? <Badge tone="accent">{t("issues.pr")}</Badge> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section className={selected ? "" : "hidden lg:block"}>
          <div className="card flex max-h-[75vh] min-h-[320px] flex-col overflow-hidden lg:sticky lg:top-20">
            {!selected ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
                <MessageSquare className="size-8 text-faint" />
                <p className="text-xs text-muted">{t("issues.title")}</p>
              </div>
            ) : detail.loading && !detail.data ? (
              <div className="space-y-3 p-4">
                <Skeleton className="h-8" />
                <Skeleton className="h-24" />
              </div>
            ) : issue ? (
              <>
                <div className="flex items-start gap-2 border-b border-line px-4 py-3">
                  <Button size="xs" variant="ghost" className="lg:hidden" onClick={() => setSelected(null)}>
                    <ArrowLeft className="size-3.5" />
                  </Button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-fg">
                      #{issue.number} {issue.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-faint">
                      {issue.user?.login} · {formatDate(issue.created_at, lang)} · {issue.state === "open" ? t("issues.open") : t("issues.closed")}
                    </p>
                  </div>
                  <Button size="xs" variant={issue.state === "open" ? "secondary" : "primary"} onClick={() => toggleState(issue)} loading={working}>
                    {issue.state === "open" ? t("issues.close") : t("issues.reopen")}
                  </Button>
                </div>
                <div className="gs-scroll flex-1 space-y-4 overflow-y-auto p-4">
                  <div className="rounded-xl border border-line bg-elev/30 p-3">
                    {issue.body ? <Markdown>{issue.body}</Markdown> : <p className="text-xs text-faint">{t("common.noDescription")}</p>}
                  </div>
                  {(detail.data?.comments ?? []).map((item) => (
                    <div key={item.id} className="rounded-xl border border-line p-3">
                      <div className="mb-2 flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.user.avatar_url} alt="" className="size-5 rounded-md" />
                        <span className="text-[11px] font-semibold text-fg">{item.user.login}</span>
                        <span className="text-[10px] text-faint">{timeAgo(item.created_at, lang)}</span>
                      </div>
                      <Markdown>{item.body}</Markdown>
                    </div>
                  ))}
                </div>
                <div className="border-t border-line p-3">
                  <Textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={3} placeholder={t("issues.addComment")} />
                  <Button size="sm" variant="primary" className="mt-2" onClick={sendComment} loading={working} disabled={!comment.trim()}>
                    <Send className="size-3.5" />
                    {t("issues.comment")}
                  </Button>
                </div>
              </>
            ) : (
              <div className="p-6 text-center text-xs text-muted">{t("common.empty")}</div>
            )}
          </div>
        </section>
      </div>

      <Modal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        size="lg"
        title={t("issues.new")}
        description={`${owner}/${repoName}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setComposerOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" onClick={submitIssue} loading={working} disabled={!title.trim()}>
              {t("common.create")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t("common.name")}>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Something is broken…" autoFocus />
          </Field>
          <Field label={t("common.description")} hint="Markdown is supported">
            <Textarea value={body} onChange={(event) => setBody(event.target.value)} rows={8} />
          </Field>
          {labels.data?.length ? (
            <Field label="Labels">
              <div className="flex flex-wrap gap-1.5">
                {labels.data.slice(0, 24).map((label) => {
                  const active = pickedLabels.includes(label.name);
                  return (
                    <button
                      key={label.id}
                      onClick={() =>
                        setPickedLabels((prev) => (active ? prev.filter((item) => item !== label.name) : [...prev, label.name]))
                      }
                      className="rounded-full px-2.5 py-1 text-[11px] font-medium transition-all"
                      style={{
                        background: `#${label.color}${active ? "44" : "1a"}`,
                        color: `#${label.color}`,
                        border: `1px solid #${label.color}${active ? "cc" : "44"}`,
                      }}
                    >
                      {label.name}
                    </button>
                  );
                })}
              </div>
            </Field>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
