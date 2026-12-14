"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Database,
  KeyRound,
  Languages,
  LogOut,
  Moon,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Field, Input, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { getRateLimit } from "@/lib/github";
import { useAsync } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { deleteProject } from "@/lib/workspace";

export default function SettingsPage() {
  const { t, lang } = useI18n();
  const settings = useApp((s) => s.settings);
  const patchSettings = useApp((s) => s.patchSettings);
  const token = useApp((s) => s.token);
  const method = useApp((s) => s.method);
  const user = useApp((s) => s.user);
  const signOut = useApp((s) => s.signOut);
  const rate = useApp((s) => s.rate);

  const [form, setForm] = useState({
    oauthClientId: settings.oauthClientId,
    oauthClientSecret: settings.oauthClientSecret,
    deviceClientId: settings.deviceClientId,
    supabaseUrl: settings.supabaseUrl,
    supabaseAnonKey: settings.supabaseAnonKey,
    proxyBase: settings.proxyBase,
  });

  const live = useAsync(() => getRateLimit(), [token], { enabled: Boolean(token) });

  const saveConnections = () => {
    patchSettings(form);
    toast.success(t("common.saved"));
  };

  const clearWorkspace = async () => {
    try {
      await deleteProject("local");
      toast.success(t("settings.cleared"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const resetAll = () => {
    try {
      localStorage.removeItem("gitshit:v1");
    } catch {
      /* ignore */
    }
    signOut();
    toast.success(t("settings.cleared"));
    window.location.href = "/login";
  };

  const core = live.data?.resources.core;

  return (
    <div>
      <PageHeader title={t("settings.title")} subtitle="Git Shit · client-side GitHub workspace" icon={<SettingsIcon className="size-5" />} />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Languages className="size-4 text-accent" />
            {t("settings.appearance")}
          </h2>
          <div className="mt-4 space-y-4">
            <Field label={t("common.language")}>
              <Segmented
                value={lang}
                onChange={(value) => patchSettings({ lang: value })}
                options={[
                  { value: "en", label: "English" },
                  { value: "ar", label: "العربية" },
                ]}
              />
            </Field>
            <Field label={t("common.theme")}>
              <Segmented
                value={settings.theme}
                onChange={(value) => patchSettings({ theme: value })}
                options={[
                  {
                    value: "dark",
                    label: (
                      <span className="flex items-center gap-1.5">
                        <Moon className="size-3.5" /> {t("common.dark")}
                      </span>
                    ),
                  },
                  {
                    value: "light",
                    label: (
                      <span className="flex items-center gap-1.5">
                        <Sun className="size-3.5" /> {t("common.light")}
                      </span>
                    ),
                  },
                ]}
              />
            </Field>
            <p className="text-[11px] leading-relaxed text-faint">{t("app.sub")}</p>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
            <KeyRound className="size-4 text-accent" />
            {t("settings.account")}
          </h2>
          {token && user ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={user.avatar_url} alt={user.login} className="size-12 rounded-2xl" />
                <div>
                  <p className="text-sm font-semibold text-fg">{user.name ?? user.login}</p>
                  <p className="text-xs text-muted" dir="ltr">
                    @{user.login}
                  </p>
                </div>
                <Badge tone="accent" className="ms-auto">
                  {t("auth.method")}: {method ?? "pat"}
                </Badge>
              </div>
              <div className="rounded-xl border border-line bg-elev/40 p-3 text-[11px] leading-relaxed text-muted">
                <p className="flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-ok" />
                  {t("auth.localNote")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => live.refresh()}
                  loading={live.loading}
                >
                  <RefreshCw className="size-3.5" />
                  {t("common.rateLimit")}
                </Button>
                {rate ? (
                  <span className="text-xs text-muted">
                    {rate.remaining}/{rate.limit} ·{" "}
                    {new Date(rate.reset * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/login">
                  <Button variant="secondary" size="sm">
                    <KeyRound className="size-3.5" />
                    {t("common.auth")}
                  </Button>
                </Link>
                <Button variant="danger" size="sm" onClick={resetAll}>
                  <LogOut className="size-3.5" />
                  {t("common.signOut")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-xs leading-relaxed text-muted">{t("common.authRequired")}</p>
              <Link href="/login">
                <Button variant="primary" size="sm">
                  <KeyRound className="size-4" />
                  {t("common.signIn")}
                </Button>
              </Link>
            </div>
          )}
        </section>

        <section className="card p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Sparkles className="size-4 text-accent" />
            {t("settings.connections")}
          </h2>
          <div className="mt-2 grid gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-line bg-elev/30 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-fg">
                <ShieldCheck className="size-4 text-accent" />
                {t("auth.oauth")}
              </p>
              <p className="text-[11px] leading-relaxed text-muted">{t("auth.oauthDesc")}</p>
              <Field label={t("auth.clientId")}>
                <Input
                  value={form.oauthClientId}
                  onChange={(event) => setForm({ ...form, oauthClientId: event.target.value })}
                  dir="ltr"
                  placeholder="Iv1.0123456789abcdef"
                />
              </Field>
              <Field label={t("auth.clientSecret")} hint={t("auth.localNote")}>
                <Input
                  type="password"
                  value={form.oauthClientSecret}
                  onChange={(event) => setForm({ ...form, oauthClientSecret: event.target.value })}
                  dir="ltr"
                />
              </Field>
            </div>

            <div className="space-y-3 rounded-2xl border border-line bg-elev/30 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-fg">
                <Smartphone className="size-4 text-accent" />
                {t("auth.device")}
              </p>
              <p className="text-[11px] leading-relaxed text-muted">{t("auth.deviceDesc")}</p>
              <Field label={t("auth.clientId")}>
                <Input
                  value={form.deviceClientId}
                  onChange={(event) => setForm({ ...form, deviceClientId: event.target.value })}
                  dir="ltr"
                  placeholder="Iv1.0123456789abcdef"
                />
              </Field>
              <Field label={t("auth.proxy")} hint={t("settings.proxyHint")}>
                <Input
                  value={form.proxyBase}
                  onChange={(event) => setForm({ ...form, proxyBase: event.target.value })}
                  dir="ltr"
                  placeholder="https://my-deployment.vercel.app"
                />
              </Field>
            </div>

            <div className="space-y-3 rounded-2xl border border-line bg-elev/30 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-fg">
                <Sparkles className="size-4 text-accent" />
                {t("auth.hosted")}
              </p>
              <p className="text-[11px] leading-relaxed text-muted">{t("auth.hostedDesc")}</p>
              <Field label={t("auth.supabaseUrl")}>
                <Input
                  value={form.supabaseUrl}
                  onChange={(event) => setForm({ ...form, supabaseUrl: event.target.value })}
                  dir="ltr"
                  placeholder="https://xyzcompany.supabase.co"
                />
              </Field>
              <Field label={t("auth.supabaseKey")}>
                <Input
                  type="password"
                  value={form.supabaseAnonKey}
                  onChange={(event) => setForm({ ...form, supabaseAnonKey: event.target.value })}
                  dir="ltr"
                />
              </Field>
            </div>

            <div className="space-y-3 rounded-2xl border border-line bg-elev/30 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-fg">
                <Check className="size-4 text-ok" />
                {t("auth.pat")}
              </p>
              <p className="text-[11px] leading-relaxed text-muted">{t("auth.patDesc")}</p>
              <p className="rounded-xl border border-line bg-surface p-3 text-[11px] text-muted">
                {t("auth.needScopes")}
              </p>
              <a
                href="https://github.com/settings/tokens/new?scopes=repo,read:user,user,notifications,delete_repo&description=Git%20Shit"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
              >
                {t("auth.createToken")}
              </a>
              <p className="text-[11px] leading-relaxed text-faint">{t("settings.proxyHint")}</p>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button variant="primary" onClick={saveConnections}>
              <Save className="size-4" />
              {t("common.save")}
            </Button>
          </div>
        </section>

        <section className="card p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Database className="size-4 text-accent" />
            {t("settings.storage")}
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-elev/30 p-4">
              <p className="text-xs font-semibold text-fg">{t("common.workspace")}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{t("settings.clearWorkspace")}</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={clearWorkspace}>
                <Trash2 className="size-3.5" />
                {t("settings.clearWorkspace")}
              </Button>
            </div>
            <div className="rounded-2xl border border-danger/30 bg-danger/5 p-4">
              <p className="text-xs font-semibold text-danger">{t("common.signOut")}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{t("auth.localNote")}</p>
              <Button variant="danger" size="sm" className="mt-3" onClick={resetAll}>
                <LogOut className="size-3.5" />
                {t("common.signOut")}
              </Button>
            </div>
          </div>
        </section>
      </div>

      {live.loading && !live.data ? <Skeleton className="mt-4 h-6" /> : null}
      {core ? (
        <p className="mt-4 text-center text-[11px] text-faint">
          GitHub core rate limit: {core.remaining}/{core.limit}
        </p>
      ) : null}
    </div>
  );
}
