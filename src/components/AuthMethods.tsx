"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExternalLink, KeyRound, ShieldCheck, Smartphone, Database, Info, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth, type AuthMethod, type DeviceStartResponse } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { BROKER_WORKER_CODE } from "@/lib/broker";
import { errorMessage } from "@/lib/utils";
import { Avatar, Button, CopyButton, Field, Input, Spinner } from "./ui";

const METHOD_META: Array<{ id: AuthMethod; nameKey: string; tagKey: string; Icon: typeof KeyRound }> = [
  { id: "pat", nameKey: "auth.pat.name", tagKey: "auth.pat.tag", Icon: KeyRound },
  { id: "device", nameKey: "auth.device.name", tagKey: "auth.device.tag", Icon: Smartphone },
  { id: "oauth", nameKey: "auth.oauth.name", tagKey: "auth.oauth.tag", Icon: ShieldCheck },
  { id: "supabase", nameKey: "auth.supabase.name", tagKey: "auth.supabase.tag", Icon: Database },
];

const TOKEN_URL =
  "https://github.com/settings/tokens/new?scopes=repo,notifications,read:user&description=Git%20Shit";

export function AuthMethodsPanel({ initialMethod = "pat" }: { initialMethod?: AuthMethod }) {
  const { t } = useI18n();
  const auth = useAuth();
  const [active, setActive] = useState<AuthMethod>(initialMethod);
  const [pat, setPat] = useState("");
  const [patBusy, setPatBusy] = useState(false);
  const [device, setDevice] = useState<DeviceStartResponse | null>(null);
  const [deviceBusy, setDeviceBusy] = useState<"idle" | "starting" | "waiting">("idle");
  const [oauthBusy, setOauthBusy] = useState(false);
  const [supaBusy, setSupaBusy] = useState(false);
  const [showBroker, setShowBroker] = useState(false);
  const [redirectUri, setRedirectUri] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setRedirectUri(auth.oauthRedirectUri());
    return () => abortRef.current?.abort();
  }, [auth.oauthRedirectUri]);

  const fail = (error: unknown) => toast.error(t(errorMessage(error)));

  const submitPat = async () => {
    if (!pat.trim()) {
      toast.error(t("auth.pat.empty"));
      return;
    }
    setPatBusy(true);
    try {
      await auth.signInWithPat(pat);
      setPat("");
      toast.success(t("auth.connected"));
    } catch (error) {
      fail(error);
    } finally {
      setPatBusy(false);
    }
  };

  const startDevice = async () => {
    abortRef.current?.abort();
    setDeviceBusy("starting");
    try {
      const started = await auth.deviceStart();
      setDevice(started);
      setDeviceBusy("waiting");
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        await auth.devicePoll(started, controller.signal);
        setDevice(null);
        setDeviceBusy("idle");
        toast.success(t("auth.connected"));
      } catch (error) {
        if (!controller.signal.aborted) {
          setDevice(null);
          setDeviceBusy("idle");
          fail(error);
        }
      }
    } catch (error) {
      setDeviceBusy("idle");
      fail(error);
    }
  };

  const cancelDevice = () => {
    abortRef.current?.abort();
    setDevice(null);
    setDeviceBusy("idle");
  };

  const startOauth = () => {
    setOauthBusy(true);
    try {
      auth.oauthStart();
    } catch (error) {
      setOauthBusy(false);
      fail(error);
    }
  };

  const startSupabase = async () => {
    setSupaBusy(true);
    try {
      await auth.supabaseStart();
    } catch (error) {
      setSupaBusy(false);
      fail(error);
    }
  };

  const brokerBlock = (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <button
        type="button"
        onClick={() => setShowBroker((previous) => !previous)}
        className="flex w-full items-center justify-between gap-2 text-start text-[0.82rem] font-bold text-slate-100"
      >
        <span className="flex items-center gap-2">
          <Info size={15} className="text-violet-300" /> {t("auth.broker.getCode")}
        </span>
        <span className="text-slate-400">{showBroker ? "−" : "+"}</span>
      </button>
      {showBroker ? (
        <div className="mt-3 space-y-2">
          <p className="text-[0.76rem] leading-relaxed text-slate-300">{t("auth.broker.codeTitle")}</p>
          <p className="text-[0.72rem] leading-relaxed text-slate-400">{t("auth.broker.codeDesc")}</p>
          <pre
            className="max-h-64 overflow-auto rounded-2xl border border-white/10 bg-[#04060c] p-3 font-mono text-[0.68rem] leading-relaxed text-slate-300"
            dir="ltr"
          >
            {BROKER_WORKER_CODE}
          </pre>
          <CopyButton value={BROKER_WORKER_CODE} />
        </div>
      ) : null}
    </div>
  );

  const connectedBanner = auth.token && auth.user ? (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3">
      <Avatar src={auth.user.avatar_url} name={auth.user.login} size={38} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-white">{auth.user.name ?? auth.user.login}</p>
        <p className="truncate text-[0.74rem] text-emerald-200">
          @{auth.user.login} · {t("auth.connectedVia", { method: t(METHOD_META.find((item) => item.id === auth.method)?.nameKey ?? "auth.methods") })}
        </p>
      </div>
      <Button size="sm" variant="ghost" onClick={auth.signOut}>
        {t("c.signOut")}
      </Button>
    </div>
  ) : null;

  let content: ReactNode = null;

  if (active === "pat") {
    content = (
      <div className="space-y-3">
        <p className="text-[0.82rem] leading-relaxed text-slate-300">{t("auth.pat.desc")}</p>
        <Field label={t("auth.pat.name")} hint={t("auth.pat.scopeHint")}>
          <div className="flex flex-wrap gap-2">
            <Input
              type="password"
              value={pat}
              onChange={(event) => setPat(event.target.value)}
              placeholder={t("auth.pat.placeholder")}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submitPat();
              }}
              className="min-w-0 flex-1 font-mono"
            />
            <Button variant="primary" onClick={() => void submitPat()} loading={patBusy}>
              <KeyRound size={15} /> {t("auth.pat.connect")}
            </Button>
          </div>
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <a href={TOKEN_URL} target="_blank" rel="noreferrer noopener" className="btn btn-sm">
            <ExternalLink size={14} /> {t("auth.pat.help")}
          </a>
          <span className="chip chip-emerald">🔒 {t("auth.pat.stored")}</span>
        </div>
      </div>
    );
  } else if (active === "device") {
    content = (
      <div className="space-y-3">
        <p className="text-[0.82rem] leading-relaxed text-slate-300">{t("auth.device.desc")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("auth.clientId")} hint={t("auth.clientIdHint")}>
            <Input
              value={auth.config.deviceClientId}
              onChange={(event) => auth.updateConfig({ deviceClientId: event.target.value })}
              placeholder="Iv1.0123456789abcdef"
              dir="ltr"
            />
          </Field>
          <Field label={t("auth.broker")} hint={t("auth.brokerHint")}>
            <Input
              value={auth.config.brokerUrl}
              onChange={(event) => auth.updateConfig({ brokerUrl: event.target.value })}
              placeholder="https://my-gitshit-broker.workers.dev"
              dir="ltr"
            />
          </Field>
        </div>

        {device ? (
          <div className="rounded-2xl border border-violet-400/30 bg-violet-500/10 p-4 text-center">
            <p className="text-[0.78rem] text-violet-100">{t("auth.device.code")}</p>
            <p className="mt-2 font-mono text-3xl font-extrabold tracking-[0.3em] text-white" dir="ltr">
              {device.user_code}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <a href={device.verification_uri} target="_blank" rel="noreferrer noopener" className="btn btn-sm btn-primary">
                <ExternalLink size={14} /> {t("auth.device.open")}
              </a>
              <CopyButton value={device.user_code} label={t("auth.device.copy")} />
              <Button size="sm" variant="ghost" onClick={cancelDevice}>
                <X size={14} /> {t("c.cancel")}
              </Button>
            </div>
            <p className="mt-3 flex items-center justify-center gap-2 text-[0.76rem] text-slate-200">
              <Spinner size={13} /> {t("auth.device.waiting")}
            </p>
          </div>
        ) : (
          <Button variant="primary" onClick={() => void startDevice()} loading={deviceBusy === "starting" || deviceBusy === "waiting"}>
            <Smartphone size={15} /> {t("auth.device.start")}
          </Button>
        )}

        {brokerBlock}
      </div>
    );
  } else if (active === "oauth") {
    content = (
      <div className="space-y-3">
        <p className="text-[0.82rem] leading-relaxed text-slate-300">{t("auth.oauth.desc")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("auth.clientId")} hint={t("auth.clientIdHint")}>
            <Input
              value={auth.config.oauthClientId}
              onChange={(event) => auth.updateConfig({ oauthClientId: event.target.value })}
              placeholder="Ov23li0123456789abcdef"
              dir="ltr"
            />
          </Field>
          <Field label={t("auth.broker")} hint={t("auth.brokerHint")}>
            <Input
              value={auth.config.brokerUrl}
              onChange={(event) => auth.updateConfig({ brokerUrl: event.target.value })}
              placeholder="https://my-gitshit-broker.workers.dev"
              dir="ltr"
            />
          </Field>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
          <p className="label">{t("auth.redirectUri")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-black/40 px-2 py-1.5 text-[0.74rem] text-sky-200" dir="ltr">
              {redirectUri || "…"}
            </code>
            <CopyButton value={redirectUri} />
          </div>
          <p className="mt-2 text-[0.72rem] leading-relaxed text-slate-400">{t("auth.redirectHint")}</p>
        </div>

        <Button variant="primary" onClick={startOauth} loading={oauthBusy}>
          <ShieldCheck size={15} /> {t("auth.oauth.start")}
        </Button>

        {brokerBlock}
      </div>
    );
  } else {
    content = (
      <div className="space-y-3">
        <p className="text-[0.82rem] leading-relaxed text-slate-300">{t("auth.supabase.desc")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("auth.supabase.url")}>
            <Input
              value={auth.config.supabaseUrl}
              onChange={(event) => auth.updateConfig({ supabaseUrl: event.target.value })}
              placeholder="https://xxxxxxxx.supabase.co"
              dir="ltr"
            />
          </Field>
          <Field label={t("auth.supabase.anon")}>
            <Input
              value={auth.config.supabaseAnon}
              onChange={(event) => auth.updateConfig({ supabaseAnon: event.target.value })}
              placeholder="eyJhbGciOi…"
              type="password"
              dir="ltr"
              autoComplete="off"
            />
          </Field>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
          <p className="label">{t("auth.redirectUri")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-black/40 px-2 py-1.5 text-[0.74rem] text-sky-200" dir="ltr">
              {redirectUri || "…"}
            </code>
            <CopyButton value={redirectUri} />
          </div>
          <p className="mt-2 text-[0.72rem] leading-relaxed text-slate-400">{t("auth.redirectHint")}</p>
        </div>
        <Button variant="primary" onClick={() => void startSupabase()} loading={supaBusy}>
          <Database size={15} /> {t("auth.supabase.start")}
        </Button>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden p-4 sm:p-6">
      {connectedBanner}

      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {METHOD_META.map(({ id, nameKey, tagKey, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActive(id)}
              className={`rounded-2xl border p-3 text-start transition ${
                isActive
                  ? "border-violet-400/50 bg-gradient-to-br from-violet-500/20 to-cyan-400/10 shadow-[0_16px_40px_-24px_rgba(139,92,246,0.9)]"
                  : "border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]"
              }`}
            >
              <span className={`flex items-center gap-2 text-[0.82rem] font-bold ${isActive ? "text-white" : "text-slate-200"}`}>
                <Icon size={16} className="text-violet-300" /> {t(nameKey)}
              </span>
              <span className="mt-1 block text-[0.68rem] font-medium text-slate-400">{t(tagKey)}</span>
            </button>
          );
        })}
      </div>

      {auth.token ? <p className="mb-3 text-[0.72rem] text-amber-200/90">{t("auth.replaceNote")}</p> : null}

      {content}
    </div>
  );
}
