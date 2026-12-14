"use client";

import { Lock, Globe, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createRepo, listOrgs, req } from "@/lib/github";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { GHOrg, GHRepo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FileIcon } from "./FileIcon";
import { Button, Field, Input, Modal, Select, Textarea, Toggle } from "./ui";

const NAME_RE = /^[A-Za-z0-9._-]+$/;

export function NewRepoModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (repo: GHRepo) => void;
}) {
  const { t } = useI18n();
  const user = useApp((s) => s.user);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [autoInit, setAutoInit] = useState(true);
  const [gitignore, setGitignore] = useState("");
  const [license, setLicense] = useState("");
  const [homepage, setHomepage] = useState("");
  const [hasIssues, setHasIssues] = useState(true);
  const [hasWiki, setHasWiki] = useState(true);
  const [hasProjects, setHasProjects] = useState(true);
  const [owner, setOwner] = useState(user?.login ?? "");
  const [orgs, setOrgs] = useState<GHOrg[]>([]);
  const [gitignores, setGitignores] = useState<string[]>([]);
  const [licenses, setLicenses] = useState<{ key: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setOwner(user?.login ?? "");
    listOrgs()
      .then(setOrgs)
      .catch(() => setOrgs([]));
    req<string[]>("/gitignores")
      .then(setGitignores)
      .catch(() => setGitignores([]));
    req<{ key: string; name: string }[]>("/licenses?per_page=100")
      .then((list) => setLicenses(list.map((l) => ({ key: l.key, name: l.name }))))
      .catch(() => setLicenses([]));
  }, [open, user?.login]);

  const nameError = name && !NAME_RE.test(name) ? "Only letters, numbers, hyphens, underscores and dots are allowed" : null;
  const valid = name.length > 0 && !nameError;

  const submit = async () => {
    if (!user || !valid) return;
    setBusy(true);
    setError(null);
    try {
      const repo = await createRepo(owner && owner !== user.login ? owner : null, user.login, {
        name,
        description: description || undefined,
        private: isPrivate,
        homepage: homepage || undefined,
        auto_init: autoInit,
        ...(autoInit && gitignore ? { gitignore_template: gitignore } : {}),
        ...(autoInit && license ? { license_template: license } : {}),
        has_issues: hasIssues,
        has_wiki: hasWiki,
        has_projects: hasProjects,
        has_downloads: true,
      });
      toast.success(t("repos.created"), { description: repo.full_name });
      onCreated(repo);
      onClose();
      setName("");
      setDescription("");
      setHomepage("");
      setGitignore("");
      setLicense("");
      setAutoInit(true);
      setIsPrivate(false);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const ownerOptions = user ? [user.login, ...orgs.map((o) => o.login)] : [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t("repos.cloneTitle")}
      description={t("repos.wizard.tip")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={submit} loading={busy} disabled={!valid}>
            {busy ? t("repos.wizard.creating") : t("common.createRepository")}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="space-y-4">
          {ownerOptions.length > 1 ? (
            <Field label="Owner">
              <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
                {ownerOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <Field label={t("common.repoName")} hint={nameError ?? undefined}>
            <div className="flex items-stretch gap-2">
              <div className="flex h-10 items-center rounded-xl border border-line bg-elev px-3 text-xs text-muted" dir="ltr">
                {owner || user?.login} /
              </div>
              <Input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value.replace(/\s+/g, "-"))}
                placeholder="hello-world"
                className={cn(nameError && "border-danger")}
                dir="ltr"
              />
            </div>
          </Field>

          <Field label={t("common.repoDescription")}>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="What is this project about?" />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("common.visibility")}>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={cn(
                    "flex items-start gap-2 rounded-xl border p-3 text-start transition-colors",
                    !isPrivate ? "border-accent/50 bg-accent/10" : "border-line hover:border-line2",
                  )}
                >
                  <Globe className="mt-0.5 size-4 text-accent" />
                  <span>
                    <span className="block text-xs font-semibold text-fg">{t("common.public")}</span>
                    <span className="block text-[10px] text-faint">Anyone can see it</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={cn(
                    "flex items-start gap-2 rounded-xl border p-3 text-start transition-colors",
                    isPrivate ? "border-accent/50 bg-accent/10" : "border-line hover:border-line2",
                  )}
                >
                  <Lock className="mt-0.5 size-4 text-warn" />
                  <span>
                    <span className="block text-xs font-semibold text-fg">{t("common.private")}</span>
                    <span className="block text-[10px] text-faint">Only you can see it</span>
                  </span>
                </button>
              </div>
            </Field>
            <Field label={t("common.homepage")}>
              <Input value={homepage} onChange={(e) => setHomepage(e.target.value)} placeholder="https://example.com" dir="ltr" />
            </Field>
          </div>

          <div className="rounded-2xl border border-line bg-elev/40 p-4">
            <p className="mb-3 text-xs font-semibold text-muted">{t("repos.wizard.init")}</p>
            <div className="space-y-3">
              <Toggle checked={autoInit} onChange={setAutoInit} label={t("common.initializeReadme")} />
              <div className={cn("grid gap-3 sm:grid-cols-2", !autoInit && "pointer-events-none opacity-50")}>
                <Field label={t("common.gitignoreTemplate")}>
                  <Select value={gitignore} onChange={(e) => setGitignore(e.target.value)} disabled={!autoInit}>
                    <option value="">{t("common.none")}</option>
                    {gitignores.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("common.licenseTemplate")}>
                  <Select value={license} onChange={(e) => setLicense(e.target.value)} disabled={!autoInit}>
                    <option value="">{t("common.none")}</option>
                    {licenses.map((l) => (
                      <option key={l.key} value={l.key}>
                        {l.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <Toggle checked={hasIssues} onChange={setHasIssues} label={t("common.issues")} />
            <Toggle checked={hasWiki} onChange={setHasWiki} label="Wiki" />
            <Toggle checked={hasProjects} onChange={setHasProjects} label="Projects" />
          </div>

          {error ? <p className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs text-danger">{error}</p> : null}
        </div>

        <div className="rounded-2xl border border-line bg-elev/40 p-4">
          <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Sparkles className="size-3.5 text-accent" />
            {t("common.customize")}
          </p>
          <div className="space-y-2 text-xs">
            <p className="text-sm font-semibold text-fg" dir="ltr">
              {owner || user?.login}/{name || "…"}
            </p>
            <p className={cn("text-faint", description ? "text-muted" : "")}>{description || t("common.noDescription")}</p>
            <div className="mt-3 space-y-1.5">
              {autoInit ? (
                <span className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-muted">
                  <FileIcon path="README.md" size={16} /> README.md
                </span>
              ) : null}
              {autoInit && gitignore ? (
                <span className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-muted">
                  <FileIcon path=".gitignore" size={16} /> .gitignore
                  <span className="ms-auto text-[10px] text-faint">{gitignore}</span>
                </span>
              ) : null}
              {autoInit && license ? (
                <span className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-muted">
                  <FileIcon path="LICENSE" size={16} /> LICENSE
                  <span className="ms-auto text-[10px] text-faint">{licenses.find((l) => l.key === license)?.name ?? license}</span>
                </span>
              ) : null}
              {!autoInit ? (
                <p className="rounded-lg border border-dashed border-line px-2 py-3 text-center text-[11px] text-faint">
                  Empty repository — push files from the editor or upload a folder afterwards.
                </p>
              ) : null}
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-faint">{t("repos.wizard.tip")}</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
