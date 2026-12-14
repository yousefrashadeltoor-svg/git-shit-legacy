"use client";

import { useEffect, useState } from "react";
import {
  Database,
  Eraser,
  Globe,
  Info,
  KeyRound,
  Languages,
  LogOut,
  RefreshCw,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Type,
} from "lucide-react";
import { toast } from "sonner";
import { AuthMethodsPanel } from "@/components/AuthMethods";
import { Avatar, Button, Field, PageHeader, Select, Toggle } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useI18n, type Lang } from "@/lib/i18n";
import { usePrefs, type ThemeName } from "@/lib/prefs";
import { clearProjects, listProjects } from "@/lib/idb";
import { formatDateTime } from "@/lib/utils";

const THEMES: Array<{ id: ThemeName; key: string }> = [
  { id: "aurora", key: "set.themeAurora" },
  { id: "graphite", key: "set.themeMono" },
  { id: "sunset", key: "set.themeSunset" },
];

const VERSION = "1.0.0";

export default function SettingsPage() {
  const { t, lang, setLang } = useI18n();
  const { prefs, setPref } = usePrefs();
  const auth = useAuth();
  const [projectCount, setProjectCount] = useState<number | null>(null);
  const [clearing, setClearing] = useState(false);
  const [rateBusy, setRateBusy] = useState(false);

  useEffect(() => {
    void listProjects()
      .then((projects) => setProjectCount(projects.length))
      .catch(() => setProjectCount(0));
  }, []);

  useEffect(() => {
    if (auth.token) void auth.refreshRate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.token]);

  const clearLocalData = async () => {
    if (!window.confirm(t("set.clearWarn"))) return;
    setClearing(true);
    try {
      const keys = [
        "gitshit:auth",
        "gitshit:authcfg",
        "gitshit:oauth",
        "gitshit:prefs",
        "gitshit:recent-repos",
        "gitshit:supabase_pending",
        "gitshit-supabase-auth",
        "gitshit:projects",
      ];
      for (const key of keys) {
        try {
          window.localStorage.removeItem(key);
        } catch {
          /* ignore */
        }
      }
      try {
        window.sessionStorage.clear();
      } catch {
        /* ignore */
      }
      await clearProjects();
      auth.signOut();
      toast.success(t("set.cleared"));
      window.setTimeout(() => window.location.reload(), 600);
    } finally {
      setClearing(false);
    }
  };

  const refreshRate = async () => {
    setRateBusy(true);
    await auth.refreshRate();
    setRateBusy(false);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={t("set.title")} subtitle={t("set.subtitle")} icon={<SettingsIcon size={22} />} />

      <section className="card p-5">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-white">
          <KeyRound size={17} className="text-violet-300" /> {t("set.account")}
        </h2>
        {auth.token && auth.user ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Avatar src={auth.user.avatar_url} name={auth.user.login} size={52} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.95rem] font-bold text-white">{auth.user.name ?? auth.user.login}</p>
                <p className="truncate text-[0.8rem] text-slate-400" dir="ltr">
                  @{auth.user.login} · {auth.user.email ?? t("profile.none")}
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={auth.signOut}>
                <LogOut size={14} /> {t("set.signOut")}
              </Button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="panel p-3">
                <p className="label">{t("set.scopes")}</p>
                {auth.scopes.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {auth.scopes.map((scope) => (
                      <span key={scope} className="chip chip-emerald">
                        {scope}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[0.78rem] text-slate-400">{t("set.noScopes")}</p>
                )}
              </div>
              <div className="panel p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="label mb-0">{t("set.rate")}</p>
                  <button type="button" onClick={() => void refreshRate()} className="text-slate-400 transition hover:text-white" title={t("c.refresh")}>
                    <RefreshCw size={13} className={rateBusy ? "animate-spin" : ""} />
                  </button>
                </div>
                {auth.rate ? (
                  <>
                    <p className="text-[0.82rem] font-semibold text-white">
                      {t("set.rateRemaining", { remaining: auth.rate.remaining, limit: auth.rate.limit })}
                    </p>
                    <p className="text-[0.72rem] text-slate-400">
                      {t("set.rateReset", { time: formatDateTime(new Date(auth.rate.reset * 1000).toISOString(), lang) })}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all"
                        style={{ width: `${Math.min(100, (auth.rate.remaining / Math.max(auth.rate.limit, 1)) * 100)}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-[0.78rem] text-slate-400">—</p>
                )}
              </div>
            </div>

            <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-500/5 px-3 py-2 text-[0.74rem] leading-relaxed text-amber-200">
              🔒 {t("set.storage")}
            </p>
          </>
        ) : (
          <p className="text-[0.85rem] text-slate-400">{t("auth.desc")}</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-white">
          <KeyRound size={17} className="text-violet-300" /> {t("set.authMethods")}
        </h2>
        <AuthMethodsPanel />
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 text-base font-bold text-white">
          <Languages size={17} className="text-violet-300" /> {t("set.language")}
        </h2>
        <p className="mb-4 text-[0.8rem] text-slate-400">{t("set.languageDesc")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              { id: "ar" as Lang, label: "العربية", dir: "rtl" as const },
              { id: "en" as Lang, label: "English", dir: "ltr" as const },
            ]
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setLang(option.id)}
              className={`flex items-center justify-between rounded-2xl border p-4 text-start transition ${
                lang === option.id
                  ? "border-violet-400/50 bg-violet-500/15"
                  : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"
              }`}
            >
              <span className="text-[0.95rem] font-bold text-white">{option.label}</span>
              <span className="chip">{option.dir === "rtl" ? "RTL →" : "LTR →"}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 text-base font-bold text-white">
          <Globe size={17} className="text-violet-300" /> {t("set.appearance")}
        </h2>
        <p className="mb-4 text-[0.8rem] text-slate-400">{t("set.theme")}</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => setPref("theme", theme.id)}
              className={`rounded-2xl border p-4 text-start transition ${
                prefs.theme === theme.id
                  ? "border-violet-400/50 bg-violet-500/15"
                  : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"
              }`}
            >
              <span
                className={`mb-2 block h-10 w-full rounded-xl ${
                  theme.id === "aurora"
                    ? "bg-gradient-to-br from-violet-500 via-indigo-600 to-cyan-400"
                    : theme.id === "graphite"
                      ? "bg-gradient-to-br from-slate-500 via-slate-700 to-slate-900"
                      : "bg-gradient-to-br from-orange-500 via-rose-600 to-purple-700"
                }`}
              />
              <span className="text-[0.82rem] font-bold text-white">{t(theme.key)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-white">
          <SlidersHorizontal size={17} className="text-violet-300" /> {t("set.editor")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`${t("ed.fontSize")} — ${prefs.fontSize}px`}>
            <input
              type="range"
              min={11}
              max={22}
              step={1}
              value={prefs.fontSize}
              onChange={(event) => setPref("fontSize", Number(event.target.value))}
              className="w-full accent-violet-500"
            />
          </Field>
          <Field label={t("ed.tabSize")}>
            <Select value={String(prefs.tabSize)} onChange={(event) => setPref("tabSize", Number(event.target.value))}>
              <option value="2">2</option>
              <option value="4">4</option>
              <option value="8">8</option>
            </Select>
          </Field>
          <div className="panel flex items-center justify-between gap-3 px-4 py-3">
            <span className="flex items-center gap-2 text-[0.84rem] font-medium text-slate-200">
              <Type size={15} /> {t("ed.wordWrap")}
            </span>
            <Toggle checked={prefs.wordWrap} onChange={(value) => setPref("wordWrap", value)} label={t("ed.wordWrap")} />
          </div>
          <div className="panel flex items-center justify-between gap-3 px-4 py-3">
            <span className="text-[0.84rem] font-medium text-slate-200">{t("ed.autosave")}</span>
            <Toggle checked={prefs.autosave} onChange={(value) => setPref("autosave", value)} label={t("ed.autosave")} />
          </div>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-white">
          <Database size={17} className="text-violet-300" /> {t("set.dataTitle")}
        </h2>
        <p className="text-[0.82rem] text-slate-300">{t("set.projectsCount", { n: projectCount ?? 0 })}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="danger" onClick={() => void clearLocalData()} loading={clearing}>
            <Eraser size={15} /> {t("set.clearData")}
          </Button>
          <span className="text-[0.74rem] text-slate-500">{t("set.clearWarn")}</span>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-2 flex items-center gap-2 text-base font-bold text-white">
          <Info size={17} className="text-violet-300" /> {t("set.about")}
        </h2>
        <p className="text-[0.84rem] leading-relaxed text-slate-300">{t("set.aboutDesc")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="chip chip-violet">{t("set.version", { v: VERSION })}</span>
          <span className="chip chip-emerald">{t("set.deploy")}</span>
          <span className="chip">GitHub REST API v2022-11-28</span>
        </div>
      </section>
    </div>
  );
}
