"use client";

import { useEffect, useMemo, useState } from "react";
import { Lock, Rocket, Settings2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  createRepo,
  getGitignoreTemplates,
  getLicenses,
  replaceTopics,
  type GhRepo,
} from "@/lib/github";
import { GITIGNORE_TEMPLATES_FALLBACK, LICENSE_FALLBACK } from "@/lib/filetypes";
import { errorMessage, parseTopicInput, sanitizeRepoName } from "@/lib/utils";
import { Button, Field, Input, Modal, Select, Textarea, Toggle } from "./ui";

export function NewRepoDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (repo: GhRepo) => void;
}) {
  const { t } = useI18n();
  const { token, user, repos, refreshRepos } = useAuth();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [autoInit, setAutoInit] = useState(true);
  const [gitignore, setGitignore] = useState("");
  const [license, setLicense] = useState("");
  const [homepage, setHomepage] = useState("");
  const [topics, setTopics] = useState("");
  const [issues, setIssues] = useState(true);
  const [wiki, setWiki] = useState(true);
  const [projects, setProjects] = useState(true);
  const [discussions, setDiscussions] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [templates, setTemplates] = useState<string[]>(GITIGNORE_TEMPLATES_FALLBACK);
  const [licenses, setLicenses] = useState(LICENSE_FALLBACK);

  useEffect(() => {
    if (!open || !token) return;
    let cancelled = false;
    getGitignoreTemplates(token)
      .then((list) => {
        if (!cancelled && Array.isArray(list) && list.length > 0) setTemplates(list);
      })
      .catch(() => undefined);
    getLicenses(token)
      .then((list) => {
        if (!cancelled && Array.isArray(list) && list.length > 0) {
          setLicenses(list.map((item) => ({ key: item.key, name: item.name })));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, token]);

  const existingNames = useMemo(
    () =>
      new Set(
        repos
          .filter((repo) => repo.owner?.login?.toLowerCase() === (user?.login ?? "").toLowerCase())
          .map((repo) => repo.name.toLowerCase()),
      ),
    [repos, user?.login],
  );

  const reset = () => {
    setName("");
    setDescription("");
    setIsPrivate(false);
    setAutoInit(true);
    setGitignore("");
    setLicense("");
    setHomepage("");
    setTopics("");
    setIssues(true);
    setWiki(true);
    setProjects(true);
    setDiscussions(false);
    setAdvanced(false);
  };

  const submit = async () => {
    if (!token) return;
    const clean = sanitizeRepoName(name);
    if (!clean) {
      toast.error(t("new.nameRequired"));
      return;
    }
    if (clean.length > 100) {
      toast.error(t("new.nameInvalid"));
      return;
    }
    if (existingNames.has(clean.toLowerCase())) {
      toast.error(t("new.nameTaken"));
      return;
    }
    setSubmitting(true);
    try {
      const repo = await createRepo(token, {
        name: clean,
        description: description.trim() || undefined,
        private: isPrivate,
        homepage: homepage.trim() || undefined,
        auto_init: autoInit,
        gitignore_template: autoInit && gitignore ? gitignore : undefined,
        license_template: autoInit && license ? license : undefined,
        has_issues: issues,
        has_wiki: wiki,
        has_projects: projects,
        has_discussions: discussions,
      });
      const topicList = parseTopicInput(topics);
      if (topicList.length > 0) {
        try {
          await replaceTopics(token, repo.owner.login, repo.name, topicList);
        } catch {
          /* topics are optional */
        }
      }
      toast.success(`${t("new.created")} · ${repo.full_name}`);
      await refreshRepos();
      onCreated?.(repo);
      reset();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={t("new.title")}
      description={t("new.desc")}
      icon={<Rocket size={19} />}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            {t("c.cancel")}
          </Button>
          <Button variant="primary" onClick={submit} loading={submitting}>
            <Rocket size={15} /> {submitting ? t("new.creating") : t("new.create")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">👤 {user?.login}</span>
          <span className="text-slate-500">/</span>
          <span className="min-w-0 truncate text-sm font-bold text-white">{sanitizeRepoName(name) || "repository-name"}</span>
        </div>

        <Field label={t("new.name")} hint={t("new.nameHint")} required>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="my-awesome-project"
            dir="ltr"
            autoFocus
          />
        </Field>

        <Field label={t("new.description")} hint={t("new.descHint")}>
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("new.description")}
            rows={2}
          />
        </Field>

        <div>
          <span className="label">{t("new.visibility")}</span>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setIsPrivate(false)}
              className={`rounded-2xl border p-3 text-start transition ${
                !isPrivate ? "border-violet-400/50 bg-violet-500/10" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-bold text-white">🌐 {t("c.public")}</span>
              <span className="mt-1 block text-[0.75rem] leading-relaxed text-slate-400">{t("new.publicDesc")}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPrivate(true)}
              className={`rounded-2xl border p-3 text-start transition ${
                isPrivate ? "border-amber-400/50 bg-amber-500/10" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-bold text-white">
                <Lock size={13} /> {t("c.private")}
              </span>
              <span className="mt-1 block text-[0.75rem] leading-relaxed text-slate-400">{t("new.privateDesc")}</span>
            </button>
          </div>
        </div>

        <div className="panel space-y-3 p-4">
          <p className="text-[0.82rem] font-bold text-white">{t("new.init")}</p>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={autoInit}
              onChange={(event) => setAutoInit(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-violet-500"
            />
            <span>
              <span className="font-semibold">{t("new.readme")}</span>
              <span className="mt-0.5 block text-[0.74rem] text-slate-400">{t("new.readmeDesc")}</span>
            </span>
          </label>

          <div className={`grid gap-3 sm:grid-cols-2 ${autoInit ? "" : "pointer-events-none opacity-45"}`}>
            <Field label={t("new.gitignore")} hint={t("new.gitignoreDesc")}>
              <Select value={gitignore} onChange={(event) => setGitignore(event.target.value)}>
                <option value="">{t("c.none")}</option>
                {templates.map((template) => (
                  <option key={template} value={template}>
                    {template}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("new.license")} hint={t("new.licenseDesc")}>
              <Select value={license} onChange={(event) => setLicense(event.target.value)}>
                <option value="">{t("c.none")}</option>
                {licenses.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("new.homepage")} className="sm:col-span-2">
            <Input
              value={homepage}
              onChange={(event) => setHomepage(event.target.value)}
              placeholder="https://example.com"
              dir="ltr"
            />
          </Field>
          <Field label={t("new.topics")} hint={t("new.topicsHint")} className="sm:col-span-2">
            <Input value={topics} onChange={(event) => setTopics(event.target.value)} placeholder="nextjs, api, tools" dir="ltr" />
          </Field>
        </div>

        <button
          type="button"
          onClick={() => setAdvanced((previous) => !previous)}
          className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.06]"
        >
          <span className="flex items-center gap-2">
            <Settings2 size={15} /> {t("new.advanced")}
          </span>
          <span className="text-slate-400">{advanced ? "−" : "+"}</span>
        </button>

        {advanced ? (
          <div className="panel grid gap-3 p-4 sm:grid-cols-2">
            {[
              { label: t("repo.hasIssues"), value: issues, set: setIssues },
              { label: t("repo.hasWiki"), value: wiki, set: setWiki },
              { label: t("repo.hasProjects"), value: projects, set: setProjects },
              { label: t("repo.hasDiscussions"), value: discussions, set: setDiscussions },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="text-[0.82rem] font-medium text-slate-200">{item.label}</span>
                <Toggle checked={item.value} onChange={item.set} label={item.label} />
              </div>
            ))}
          </div>
        ) : null}

        <p className="flex items-center gap-2 text-[0.72rem] text-slate-500">
          <Sparkles size={13} /> {t("home.noToken")}
        </p>
      </div>
    </Modal>
  );
}
