"use client";

import { ArrowRight, Check, Copy, ExternalLink, KeyRound, ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getUser } from "@/lib/github";
import { useI18n } from "@/lib/i18n";
import { useApp, type AuthMethod } from "@/lib/store";
import type { GHUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button, Field, Input, Spinner } from "@/components/ui";

type Method = AuthMethod;

const SCOPES = "repo read:user user notifications";

function readPersistedSettings(): Partial<{ oauthClientId: string; oauthClientSecret: string; proxyBase: string; deviceClientId: string }> {
  try {
    const raw = localStorage.getItem("gitshit:v1");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { state?: { settings?: Record<string, string> } };
    return parsed.state?.settings ?? {};
  } catch {
    return {};
  }
}

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const setAuth = useApp((s) => s.setAuth);
  const patchSettings = useApp((s) => s.patchSettings);
  const settings = useApp((s) => s.settings);
  const token = useApp((s) => s.token);
  const user = useApp((s) => s.user);

  const [method, setMethod] = useState<Method>("pat");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // PAT
  const [pat, setPat] = useState("");

  // OAuth
  const [clientId, setClientId] = useState(settings.oauthClientId);
  const [clientSecret, setClientSecret] = useState(settings.oauthClientSecret);

  // Device flow
  const [deviceClientId, setDeviceClientId] = useState(settings.deviceClientId);
  const [device, setDevice] = useState<{ userCode: string; deviceCode: string; uri: string; interval: number } | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<string | null>(null);
  const deviceAbort = useRef(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Supabase / hosted auth
  const [supabaseUrl, setSupabaseUrl] = useState(settings.supabaseUrl);
  const [supabaseKey, setSupabaseAnonKey] = useState(settings.supabaseAnonKey);

  const [serverConfig, setServerConfig] = useState<{ oauthClientId: string; deviceClientId: string; hasSecret: boolean } | null>(null);
  const proxy = (settings.proxyBase || "").replace(/\/$/, "");
  const apiUrl = useCallback((path: string) => `${proxy}${path}`, [proxy]);

  const finish = useCallback(
    async (accessToken: string, authMethod: AuthMethod) => {
      setBusy(true);
      setError(null);
      try {
        const me: GHUser = await getUser(accessToken);
        setAuth(accessToken, authMethod, me);
        toast.success(`${t("auth.welcome")} ${me.name ?? me.login}`, { description: t("auth.success") });
        router.replace("/");
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        setError(`${t("auth.invalid")}: ${message}`);
        toast.error(t("auth.invalid"), { description: message });
      } finally {
        setBusy(false);
      }
    },
    [router, setAuth, t],
  );

  /* ------------------------------ server config ----------------------------- */
  useEffect(() => {
    let alive = true;
    fetch(apiUrl("/api/auth/config"), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        setServerConfig(data);
        if (data.oauthClientId) {
          setClientId((current) => current || data.oauthClientId);
        }
        if (data.deviceClientId) setDeviceClientId((current) => current || data.deviceClientId);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [apiUrl]);

  /* --------------------------- returning from OAuth -------------------------- */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");

    const finishFromHash = async () => {
      // Supabase (implicit flow) returns tokens in the URL fragment.
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const providerToken = hash.get("provider_token");
      if (!providerToken) return;
      window.history.replaceState(null, "", window.location.pathname);
      await finish(providerToken, "supabase");
    };

    if (!code) {
      void finishFromHash();
      return;
    }

    const stored = readPersistedSettings();
    const expectedState = sessionStorage.getItem("gitshit:oauth_state");
    if (expectedState && state && expectedState !== state) {
      setError("OAuth state mismatch — the request was not started from this tab.");
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }

    const run = async () => {
      setBusy(true);
      setMethod("oauth");
      try {
        const response = await fetch(apiUrl("/api/auth/oauth/token"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            clientId: stored.oauthClientId || clientId,
            clientSecret: stored.oauthClientSecret || clientSecret,
            redirectUri: `${window.location.origin}${window.location.pathname}`,
          }),
        });
        const data = (await response.json()) as { access_token?: string; error?: string; error_description?: string };
        window.history.replaceState(null, "", window.location.pathname);
        if (data.access_token) {
          await finish(data.access_token, "oauth");
        } else {
          setError(data.error_description ?? data.error ?? "OAuth exchange failed");
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
        sessionStorage.removeItem("gitshit:oauth_state");
      }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      deviceAbort.current = true;
    };
  }, []);

  useEffect(() => {
    setClientId((v) => v || settings.oauthClientId);
    setClientSecret((v) => v || settings.oauthClientSecret);
    setDeviceClientId((v) => v || settings.deviceClientId);
    setSupabaseUrl((v) => v || settings.supabaseUrl);
    setSupabaseAnonKey((v) => v || settings.supabaseAnonKey);
  }, [settings.oauthClientId, settings.oauthClientSecret, settings.deviceClientId, settings.supabaseUrl, settings.supabaseAnonKey]);

  /* --------------------------------- actions -------------------------------- */

  const connectPat = async () => {
    const value = pat.trim();
    if (!value) {
      setError(t("auth.tokenPlaceholder"));
      return;
    }
    await finish(value, "pat");
  };

  const startOAuth = () => {
    const id = clientId.trim() || serverConfig?.oauthClientId || "";
    if (!id) {
      setError("A GitHub OAuth App Client ID is required. Create one at github.com/settings/developers.");
      return;
    }
    const secret = clientSecret.trim() || "";
    if (!secret && !serverConfig?.hasSecret) {
      setError("The OAuth Web Flow needs the Client Secret to exchange the code. Add it below (or set GITHUB_OAUTH_CLIENT_SECRET on the server).");
      return;
    }
    patchSettings({ oauthClientId: id, oauthClientSecret: secret });
    const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem("gitshit:oauth_state", state);
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", id);
    url.searchParams.set("redirect_uri", `${window.location.origin}${window.location.pathname}`);
    url.searchParams.set("scope", SCOPES);
    url.searchParams.set("state", state);
    url.searchParams.set("allow_signup", "true");
    window.location.href = url.toString();
  };

  const pollDevice = async (deviceCode: string, id: string, interval: number) => {
    deviceAbort.current = false;
    let wait = Math.max(interval, 5);
    while (!deviceAbort.current) {
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
      if (deviceAbort.current) return;
      try {
        const response = await fetch(apiUrl("/api/auth/device/token"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clientId: id, deviceCode }),
        });
        const data = (await response.json()) as { access_token?: string; error?: string; error_description?: string };
        if (data.access_token) {
          setDevice(null);
          setDeviceStatus(t("auth.success"));
          await finish(data.access_token, "device");
          return;
        }
        if (data.error === "authorization_pending") {
          setDeviceStatus(t("auth.waiting"));
          continue;
        }
        if (data.error === "slow_down") {
          wait += 5;
          continue;
        }
        setError(data.error_description ?? data.error ?? "Device flow failed");
        setDevice(null);
        return;
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setDevice(null);
        return;
      }
    }
  };

  const startDevice = async () => {
    const id = deviceClientId.trim() || serverConfig?.deviceClientId || "";
    if (!id) {
      setError("A GitHub OAuth App Client ID with Device Flow enabled is required.");
      return;
    }
    setBusy(true);
    setError(null);
    setDeviceStatus(t("auth.waiting"));
    try {
      patchSettings({ deviceClientId: id });
      const response = await fetch(apiUrl("/api/auth/device/code"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: id, scope: SCOPES }),
      });
      const data = (await response.json()) as {
        device_code?: string;
        user_code?: string;
        verification_uri?: string;
        interval?: number;
        error?: string;
        error_description?: string;
      };
      if (!data.device_code || !data.user_code) {
        setError(data.error_description ?? data.error ?? "Could not start the device flow");
        setDeviceStatus(null);
        return;
      }
      setDevice({
        userCode: data.user_code,
        deviceCode: data.device_code,
        uri: data.verification_uri ?? "https://github.com/login/device",
        interval: data.interval ?? 5,
      });
      void pollDevice(data.device_code, id, data.interval ?? 5);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setDeviceStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const startSupabase = () => {
    const url = (supabaseUrl.trim() || settings.supabaseUrl).replace(/\/$/, "");
    if (!url) {
      setError("Enter your Supabase project URL (or set NEXT_PUBLIC_SUPABASE_URL).");
      return;
    }
    patchSettings({ supabaseUrl: url, supabaseAnonKey: supabaseKey.trim() });
    const authorize = new URL(`${url}/auth/v1/authorize`);
    authorize.searchParams.set("provider", "github");
    authorize.searchParams.set("redirect_to", `${window.location.origin}${window.location.pathname}`);
    authorize.searchParams.set("scopes", SCOPES.replace(/ /g, ","));
    window.location.href = authorize.toString();
  };

  const methods: { key: Method; label: string; description: string; icon: React.ReactNode }[] = [
    { key: "pat", label: t("auth.pat"), description: t("auth.patDesc"), icon: <KeyRound className="size-4" /> },
    { key: "oauth", label: t("auth.oauth"), description: t("auth.oauthDesc"), icon: <ShieldCheck className="size-4" /> },
    { key: "device", label: t("auth.device"), description: t("auth.deviceDesc"), icon: <Smartphone className="size-4" /> },
    { key: "supabase", label: t("auth.hosted"), description: t("auth.hostedDesc"), icon: <Sparkles className="size-4" /> },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 text-[11px] font-medium text-muted">
          <ShieldCheck className="size-3.5 text-accent" />
          {t("auth.localNote")}
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-fg sm:text-4xl">{t("auth.title")}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-muted">{t("auth.subtitle")}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-2">
          {methods.map((item) => (
            <button
              key={item.key}
              onClick={() => {
                setMethod(item.key);
                setError(null);
              }}
              className={cn(
                "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-start transition-all",
                method === item.key
                  ? "border-accent/50 bg-accent/10 shadow-lg shadow-accent/10"
                  : "border-line bg-surface hover:border-line2",
              )}
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-xl",
                  method === item.key ? "bg-accent text-white" : "bg-elev text-muted",
                )}
              >
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-fg">{item.label}</span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{item.description}</span>
              </span>
            </button>
          ))}
          <div className="rounded-2xl border border-line bg-elev/40 p-3.5 text-[11px] leading-relaxed text-muted">
            {t("app.sub")}
          </div>
        </div>

        <div className="card p-5 sm:p-6">
          {token && user ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ok/30 bg-ok/10 p-4">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={user.avatar_url} alt={user.login} className="size-10 rounded-xl" />
                <div>
                  <p className="text-sm font-semibold text-fg">
                    {t("common.signedInAs")} {user.login}
                  </p>
                  <p className="text-xs text-muted">{t("auth.success")}</p>
                </div>
              </div>
              <Link href="/" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-surface px-3.5 text-xs font-semibold text-fg">
                {t("common.home")} <ArrowRight className="size-3.5" />
              </Link>
            </div>
          ) : null}

          {busy ? (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-elev/60 px-3 py-2 text-xs text-muted">
              <Spinner /> {t("auth.connecting")}
            </div>
          ) : null}

          {error ? (
            <div className="mb-4 rounded-xl border border-danger/30 bg-danger/5 px-3 py-2.5 text-xs leading-relaxed text-danger">{error}</div>
          ) : null}

          {method === "pat" ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-fg">{t("auth.pat")}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">{t("auth.patDesc")}</p>
              </div>
              <Field label={t("auth.token")} hint={t("auth.needScopes")}>
                <Input
                  type="password"
                  value={pat}
                  onChange={(e) => setPat(e.target.value)}
                  placeholder={t("auth.tokenPlaceholder")}
                  autoComplete="off"
                  dir="ltr"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void connectPat();
                  }}
                />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" onClick={connectPat} loading={busy}>
                  <KeyRound className="size-4" />
                  {t("auth.connect")}
                </Button>
                <a
                  href="https://github.com/settings/tokens/new?scopes=repo,read:user,user,notifications&description=Git%20Shit"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  {t("auth.createToken")}
                </a>
              </div>
              <p className="rounded-xl border border-line bg-elev/40 p-3 text-[11px] leading-relaxed text-muted">{t("auth.localNote")}</p>
            </div>
          ) : null}

          {method === "oauth" ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-fg">{t("auth.oauth")}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">{t("auth.oauthDesc")}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("auth.clientId")}>
                  <Input value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="Iv1.0123456789abcdef" dir="ltr" />
                </Field>
                <Field label={t("auth.clientSecret")}>
                  <Input type="password" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} placeholder="••••••••••••" dir="ltr" />
                </Field>
              </div>
              <Field label={t("auth.proxy")} hint={t("settings.proxyHint")}>
                <Input value={proxy} readOnly placeholder="(this site)" dir="ltr" />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" onClick={startOAuth}>
                  <ShieldCheck className="size-4" />
                  {t("auth.continueSupabase")}
                </Button>
                <a
                  href="https://github.com/settings/developers"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  github.com/settings/developers
                </a>
              </div>
              <p className="rounded-xl border border-line bg-elev/40 p-3 text-[11px] leading-relaxed text-muted">
                Set the OAuth app&apos;s <b>Authorization callback URL</b> to{" "}
                <code className="rounded bg-surface px-1 py-0.5" dir="ltr">
                  {typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}` : "/login"}
                </code>
                . The authorization code is exchanged by the stateless proxy at <code dir="ltr">/api/auth/oauth/token</code>; nothing is stored on the server.
                {serverConfig?.oauthClientId ? " A server-side OAuth app is already configured — you can leave the client ID as-is." : ""}
              </p>
            </div>
          ) : null}

          {method === "device" ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-fg">{t("auth.device")}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">{t("auth.deviceDesc")}</p>
              </div>
              <Field label={t("auth.clientId")} hint="Enable “Device Flow” in your OAuth app settings.">
                <Input value={deviceClientId} onChange={(e) => setDeviceClientId(e.target.value)} placeholder="Iv1.0123456789abcdef" dir="ltr" />
              </Field>

              {device ? (
                <div className="rounded-2xl border border-accent/30 bg-accent/5 p-4 text-center">
                  <p className="text-xs text-muted">{t("auth.deviceCode")}</p>
                  <div className="mt-2 flex items-center justify-center gap-2">
                    <code className="rounded-xl border border-line bg-surface px-4 py-2 text-2xl font-bold tracking-[0.3em] text-fg" dir="ltr">
                      {device.userCode}
                    </code>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        await navigator.clipboard.writeText(device.userCode);
                        setCopiedCode(true);
                        toast.success(t("common.copied"));
                        setTimeout(() => setCopiedCode(false), 1500);
                      }}
                    >
                      {copiedCode ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    </Button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                    <a
                      href={device.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,var(--gs-accent),var(--gs-accent2))] px-3.5 py-2 text-xs font-semibold text-white"
                    >
                      <ExternalLink className="size-3.5" />
                      {t("auth.openGithub")}
                    </a>
                    <span className="flex items-center gap-1.5 text-[11px] text-muted">
                      <Spinner /> {deviceStatus ?? t("auth.waiting")}
                    </span>
                  </div>
                </div>
              ) : (
                <Button variant="primary" onClick={startDevice} loading={busy}>
                  <Smartphone className="size-4" />
                  {t("auth.deviceStart")}
                </Button>
              )}
              <p className="rounded-xl border border-line bg-elev/40 p-3 text-[11px] leading-relaxed text-muted">
                github.com has no CORS headers on its device endpoints, so this flow is relayed through the stateless proxy at{" "}
                <code dir="ltr">/api/auth/device/*</code>. No secret is involved and nothing is stored.
              </p>
            </div>
          ) : null}

          {method === "supabase" ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-fg">{t("auth.hosted")}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">{t("auth.hostedDesc")}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("auth.supabaseUrl")}>
                  <Input value={supabaseUrl} onChange={(e) => setSupabaseUrl(e.target.value)} placeholder="https://xyzcompany.supabase.co" dir="ltr" />
                </Field>
                <Field label={t("auth.supabaseKey")}>
                  <Input type="password" value={supabaseKey} onChange={(e) => setSupabaseAnonKey(e.target.value)} placeholder="eyJhbGciOi…" dir="ltr" />
                </Field>
              </div>
              <Button variant="primary" onClick={startSupabase}>
                <Sparkles className="size-4" />
                {t("auth.continueSupabase")}
              </Button>
              <p className="rounded-xl border border-line bg-elev/40 p-3 text-[11px] leading-relaxed text-muted">
                In Supabase: enable the GitHub provider (Authentication → Providers) and add this page to the redirect allow-list. Supabase returns a
                GitHub <code dir="ltr">provider_token</code>, which Git Shit uses directly against the GitHub API — your Supabase session never leaves the browser.
              </p>
            </div>
          ) : null}

          <div className="mt-6 border-t border-line pt-4">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-fg">
              {t("auth.skip")} <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
