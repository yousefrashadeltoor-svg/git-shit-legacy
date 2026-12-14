"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, GitBranch, Globe, KeyRound, Lock, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RepoHeader } from "@/components/RepoHeader";
import { Button, EmptyState, ErrorState, Field, Input, Modal, Select, Skeleton, SpinnerBlock, Textarea, Toggle } from "@/components/ui";
import { createBranch, deleteBranch, deleteRepo, getRepo, listBranches, patchRepo } from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";

export default function RepoSettingsPage() {
  return (
    <Suspense fallback={<SpinnerBlock />}>
      <SettingsInner />
    </Suspense>
  );
}

function SettingsInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { t } = useI18n();
  const token = useApp((s) => s.token);
  const owner = sp.get("o") ?? "";
  const repoName = sp.get("r") ?? "";

  const ctx = useAsync(async () => {
    const [info, branches] = await Promise.all([getRepo(owner, repoName), listBranches(owner, repoName)]);
    return { info, branches };
  }, [owner, repoName, token, sp], { enabled: Boolean(owner && repoName && token) });

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [homepage, setHomepage] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [archived, setArchived] = useState(false);
  const [hasIssues, setHasIssues] = useState(true);
  const [hasWiki, setHasWiki] = useState(true);
  const [hasProjects, setHasProjects] = useState(true);
  const [defaultBranch, setDefaultBranch] = useState("main");
  const [saving, setSaving] = useState(false);
  const [newBranch, setNewBranch] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [working, setWorking] = useState(false);

  useEffect(() => {
    const info = ctx.data?.info;
    if (!info) return;
    setName(info.name);
    setDescription(info.description ?? "");
    setHomepage(info.homepage ?? "");
    setIsPrivate(info.private);
    setArchived(info.archived);
    setHasIssues(info.has_issues);
    setHasWiki(info.has_wiki);
    setHasProjects(info.has_projects);
    setDefaultBranch(info.default_branch);
  }, [ctx.data]);

  const save = async () => {
    if (!ctx.data) return;
    const patch: Record<string, unknown> = {
      description: description || null,
      homepage: homepage || null,
      private: isPrivate,
      archived,
      has_issues: hasIssues,
      has_wiki: hasWiki,
      has_projects: hasProjects,
    };
    const renamed = name.trim() && name.trim() !== ctx.data.info.name;
    if (renamed) patch.name = name.trim();
    if (defaultBranch !== ctx.data.info.default_branch) patch.default_branch = defaultBranch;

    setSaving(true);
    try {
      const updated = await patchRepo(owner, repoName, patch);
      toast.success(t("common.saved"), { description: updated.full_name });
      if (renamed) {
        router.replace(`/repo/settings?o=${encodeURIComponent(updated.owner.login)}&r=${encodeURIComponent(updated.name)}`);
        return;
      }
      await ctx.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!ctx.data) return;
    setWorking(true);
    try {
      await deleteRepo(owner, repoName);
      toast.success(t("repo.deleted"), { description: `${owner}/${repoName}` });
      router.push("/repos");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"), {
        description: "Deleting a repository needs the delete_repo scope on classic tokens.",
      });
    } finally {
      setWorking(false);
    }
  };

  const addBranch = async () => {
    const branch = newBranch.trim().replace(/\s+/g, "-");
    if (!branch) return;
    setWorking(true);
    try {
      const base = ctx.data?.info.default_branch ?? "main";
      const info = await getRepo(owner, repoName);
      const branches = await listBranches(owner, repoName);
      const parent = branches.find((item) => item.name === base);
      if (!parent) {
        const fresh = await listBranches(owner, repoName);
        const first = fresh[0];
        if (!first) throw new Error("This repository has no commits yet");
        await createBranch(owner, repoName, branch, first.commit.sha);
      } else {
        await createBranch(owner, repoName, branch, parent.commit.sha);
      }
      toast.success(`${t("common.branches")}: ${branch}`);
      setNewBranch("");
      void info;
      await ctx.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setWorking(false);
    }
  };

  const removeBranch = async (branch: string) => {
    setWorking(true);
    try {
      await deleteBranch(owner, repoName, branch);
      toast.success(`${branch} ${t("repo.deleted")}`);
      await ctx.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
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
  if (!ctx.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  const { info, branches } = ctx.data;

  return (
    <div>
      <RepoHeader owner={owner} repo={repoName} info={info} tab="settings" />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-fg">{t("common.overview")}</h2>
            <div className="mt-4 space-y-4">
              <Field label={t("common.repoName")}>
                <Input value={name} onChange={(event) => setName(event.target.value)} dir="ltr" />
              </Field>
              <Field label={t("common.description")}>
                <Textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} placeholder={t("common.noDescription")} />
              </Field>
              <Field label={t("common.homepage")} hint="Shown in the About panel">
                <Input value={homepage} onChange={(event) => setHomepage(event.target.value)} placeholder="https://example.com" dir="ltr" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("common.defaultBranch")}>
                  <Select value={defaultBranch} onChange={(event) => setDefaultBranch(event.target.value)}>
                    {branches.map((branch) => (
                      <option key={branch.name} value={branch.name}>
                        {branch.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("common.visibility")}>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPrivate(false)}
                      className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-medium transition-colors ${
                        !isPrivate ? "border-accent/50 bg-accent/10 text-fg" : "border-line text-muted hover:border-line2"
                      }`}
                    >
                      <Globe className="size-4 text-accent" />
                      {t("common.public")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPrivate(true)}
                      className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-medium transition-colors ${
                        isPrivate ? "border-warn/50 bg-warn/10 text-fg" : "border-line text-muted hover:border-line2"
                      }`}
                    >
                      <Lock className="size-4 text-warn" />
                      {t("common.private")}
                    </button>
                  </div>
                </Field>
              </div>
              <div className="flex flex-wrap gap-5 border-t border-line pt-4">
                <Toggle checked={hasIssues} onChange={setHasIssues} label={t("common.issues")} />
                <Toggle checked={hasWiki} onChange={setHasWiki} label="Wiki" />
                <Toggle checked={hasProjects} onChange={setHasProjects} label="Projects" />
                <Toggle checked={archived} onChange={setArchived} label={t("common.archived")} />
              </div>
              <div className="flex justify-end">
                <Button variant="primary" onClick={save} loading={saving}>
                  <Save className="size-4" />
                  {t("common.save")}
                </Button>
              </div>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
                <GitBranch className="size-4 text-accent" />
                {t("common.branches")}
              </h2>
              <Button size="xs" variant="ghost" onClick={() => void ctx.refresh()} loading={ctx.loading}>
                <RefreshCw className="size-3.5" />
              </Button>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {branches.map((branch) => (
                <li key={branch.name} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-fg" dir="ltr">
                    {branch.name}
                  </span>
                  {branch.name === info.default_branch ? (
                    <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] text-accent">{t("common.defaultBranch")}</span>
                  ) : (
                    <Button size="xs" variant="ghost" className="text-danger" onClick={() => removeBranch(branch.name)} disabled={working}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                  <span className="text-[10px] text-faint" dir="ltr">
                    {branch.commit.sha.slice(0, 7)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
              <Field label={t("common.new") + " " + t("common.branch")} className="min-w-48 flex-1">
                <Input value={newBranch} onChange={(event) => setNewBranch(event.target.value)} placeholder="feature/new-thing" dir="ltr" />
              </Field>
              <Button variant="secondary" onClick={addBranch} loading={working} disabled={!newBranch.trim()}>
                <Plus className="size-4" />
                {t("common.create")}
              </Button>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="card border-danger/30 p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-danger">
              <Archive className="size-4" />
              {t("common.dangerZone")}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {t("common.deleteRepository")} — {owner}/{repoName}
            </p>
            <Button variant="danger" className="mt-3 w-full" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="size-4" />
              {t("common.delete")}
            </Button>
            <p className="mt-2 text-[10px] leading-relaxed text-faint">
              Classic tokens need the <code dir="ltr">delete_repo</code> scope. Fine-grained tokens need Administration: read &amp; write.
            </p>
          </div>
          <div className="card p-5 text-[11px] leading-relaxed text-muted">
            <p className="text-xs font-semibold text-fg">{t("common.about")}</p>
            <p className="mt-2" dir="ltr">
              {info.full_name}
            </p>
            <p>fork: {String(info.fork)}</p>
            <p>stars: {info.stargazers_count}</p>
            <p>watchers: {info.watchers_count}</p>
            <p>size: {info.size} KB</p>
          </div>
        </aside>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setConfirmText("");
        }}
        title={t("common.deleteRepository")}
        description={`${owner}/${repoName}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" loading={working} disabled={confirmText !== info.name} onClick={remove}>
              <Trash2 className="size-4" />
              {t("common.delete")}
            </Button>
          </>
        }
      >
        <Field label={t("common.confirmDelete")}>
          <Input value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder={info.name} dir="ltr" autoFocus />
        </Field>
      </Modal>
    </div>
  );
}
