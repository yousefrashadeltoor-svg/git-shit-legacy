"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  GITHUB_API,
  GhError,
  getRateLimit,
  getUser,
  listRepos,
  type GhRepo,
  type GhUser,
} from "./github";
import { randomId, sleep, withBase } from "./utils";

export type AuthMethod = "pat" | "device" | "oauth" | "supabase";

export type AuthConfig = {
  deviceClientId: string;
  oauthClientId: string;
  brokerUrl: string;
  supabaseUrl: string;
  supabaseAnon: string;
};

export type DeviceStartResponse = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
};

export type RateInfo = { limit: number; remaining: number; reset: number };

const AUTH_KEY = "gitshit:auth";
const CONFIG_KEY = "gitshit:authcfg";
const OAUTH_KEY = "gitshit:oauth";
const SUPABASE_PENDING_KEY = "gitshit:supabase_pending";

export const DEFAULT_SCOPES = "repo notifications read:user";

const DEFAULT_CONFIG: AuthConfig = {
  deviceClientId: "",
  oauthClientId: "",
  brokerUrl: "",
  supabaseUrl: "",
  supabaseAnon: "",
};

type StoredAuth = { token: string; method: AuthMethod };

type AuthContextValue = {
  token: string | null;
  method: AuthMethod | null;
  user: GhUser | null;
  repos: GhRepo[];
  loading: boolean;
  busy: boolean;
  error: string | null;
  scopes: string[];
  rate: RateInfo | null;
  config: AuthConfig;
  updateConfig: (patch: Partial<AuthConfig>) => void;
  signInWithPat: (token: string) => Promise<void>;
  signInWithToken: (token: string, method: AuthMethod) => Promise<void>;
  signOut: () => void;
  refreshUser: () => Promise<void>;
  refreshRepos: () => Promise<void>;
  refreshRate: () => Promise<void>;
  deviceStart: () => Promise<DeviceStartResponse>;
  devicePoll: (device: DeviceStartResponse, signal: AbortSignal) => Promise<string>;
  oauthStart: () => void;
  oauthRedirectUri: () => string;
  completeOAuthCallback: (code: string, state: string) => Promise<void>;
  supabaseStart: () => Promise<void>;
  completeSupabaseCallback: () => Promise<void>;
  clearError: () => void;
  setError: (message: string | null) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

function trimSlash(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function createPkce(): Promise<{ verifier: string; challenge: string }> {
  const random = new Uint8Array(48);
  crypto.getRandomValues(random);
  const verifier = base64UrlEncode(random).slice(0, 96);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64UrlEncode(new Uint8Array(digest)) };
}

async function readScopes(token: string): Promise<string[]> {
  try {
    const response = await fetch(`${GITHUB_API}/user`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    });
    const header = response.headers.get("x-oauth-scopes");
    if (!header) return [];
    return header
      .split(",")
      .map((scope) => scope.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [method, setMethod] = useState<AuthMethod | null>(null);
  const [user, setUser] = useState<GhUser | null>(null);
  const [repos, setRepos] = useState<GhRepo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scopes, setScopes] = useState<string[]>([]);
  const [rate, setRate] = useState<RateInfo | null>(null);
  const [config, setConfig] = useState<AuthConfig>(DEFAULT_CONFIG);
  const tokenRef = useRef<string | null>(null);

  const persistAuth = useCallback((nextToken: string | null, nextMethod: AuthMethod | null) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    setMethod(nextMethod);
    if (nextToken && nextMethod) writeJson(AUTH_KEY, { token: nextToken, method: nextMethod } satisfies StoredAuth);
    else {
      try {
        window.localStorage.removeItem(AUTH_KEY);
      } catch {
        /* ignore */
      }
    }
  }, []);

  const applyToken = useCallback(
    async (nextToken: string, nextMethod: AuthMethod) => {
      setError(null);
      setBusy(true);
      try {
        const profile = await getUser(nextToken);
        persistAuth(nextToken, nextMethod);
        setUser(profile);
        void readScopes(nextToken).then(setScopes);
        void getRateLimit(nextToken)
          .then((data) => setRate({ limit: data.resources.core.limit, remaining: data.resources.core.remaining, reset: data.resources.core.reset }))
          .catch(() => undefined);
        void listRepos(nextToken)
          .then(setRepos)
          .catch(() => undefined);
      } catch (err) {
        if (err instanceof GhError && err.status === 401) throw new Error("auth.pat.invalid");
        if (err instanceof GhError && err.status === 403) throw new Error("auth.insufficient");
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [persistAuth],
  );

  const signInWithToken = useCallback(async (nextToken: string, nextMethod: AuthMethod) => {
    await applyToken(nextToken, nextMethod);
  }, [applyToken]);

  const signInWithPat = useCallback(
    async (raw: string) => {
      const value = raw.trim();
      if (!value) throw new Error("auth.pat.empty");
      await applyToken(value, "pat");
    },
    [applyToken],
  );

  const signOut = useCallback(() => {
    persistAuth(null, null);
    setUser(null);
    setRepos([]);
    setScopes([]);
    setRate(null);
    setError(null);
  }, [persistAuth]);

  const refreshUser = useCallback(async () => {
    const current = tokenRef.current;
    if (!current) return;
    try {
      setUser(await getUser(current));
    } catch {
      /* ignore */
    }
  }, []);

  const refreshRepos = useCallback(async () => {
    const current = tokenRef.current;
    if (!current) {
      setRepos([]);
      return;
    }
    try {
      setRepos(await listRepos(current));
    } catch {
      /* ignore */
    }
  }, []);

  const refreshRate = useCallback(async () => {
    const current = tokenRef.current;
    if (!current) return;
    try {
      const data = await getRateLimit(current);
      setRate({ limit: data.resources.core.limit, remaining: data.resources.core.remaining, reset: data.resources.core.reset });
    } catch {
      /* ignore */
    }
  }, []);

  /* ---------------- restore session ---------------- */
  useEffect(() => {
    const storedConfig = readJson<AuthConfig>(CONFIG_KEY);
    const merged = { ...DEFAULT_CONFIG, ...(storedConfig ?? {}) };
    setConfig(merged);
    const storedAuth = readJson<StoredAuth>(AUTH_KEY);
    if (storedAuth?.token) {
      tokenRef.current = storedAuth.token;
      setToken(storedAuth.token);
      setMethod(storedAuth.method);
      void getUser(storedAuth.token)
        .then((profile) => {
          setUser(profile);
          void readScopes(storedAuth.token).then(setScopes);
          void getRateLimit(storedAuth.token)
            .then((data) => setRate({ limit: data.resources.core.limit, remaining: data.resources.core.remaining, reset: data.resources.core.reset }))
            .catch(() => undefined);
          return listRepos(storedAuth.token);
        })
        .then((list) => {
          if (list) setRepos(list);
        })
        .catch(() => {
          persistAuth(null, null);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [persistAuth]);

  const updateConfig = useCallback((patch: Partial<AuthConfig>) => {
    setConfig((previous) => {
      const next = { ...previous, ...patch };
      writeJson(CONFIG_KEY, next);
      return next;
    });
  }, []);

  /* ---------------- device flow ---------------- */
  const deviceStart = useCallback(async (): Promise<DeviceStartResponse> => {
    const clientId = config.deviceClientId.trim() || config.oauthClientId.trim();
    if (!clientId) throw new Error("auth.needClientId");
    const broker = trimSlash(config.brokerUrl);
    const endpoint = broker ? `${broker}/device/code` : "https://github.com/login/device/code";
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams({ client_id: clientId, scope: DEFAULT_SCOPES }),
      });
    } catch {
      throw new Error(broker ? "c.offline" : "auth.broker.need");
    }
    const data = (await response.json().catch(() => ({}))) as Partial<DeviceStartResponse> & {
      error?: string;
      error_description?: string;
    };
    if (data.error) {
      if (data.error === "device_flow_disabled") throw new Error("auth.device.disabled");
      throw new Error(data.error_description || data.error);
    }
    if (!data.device_code || !data.user_code) throw new Error(broker ? "c.error" : "auth.broker.need");
    return {
      device_code: data.device_code,
      user_code: data.user_code,
      verification_uri: data.verification_uri ?? "https://github.com/login/device",
      expires_in: data.expires_in ?? 900,
      interval: data.interval ?? 5,
    };
  }, [config.brokerUrl, config.deviceClientId, config.oauthClientId]);

  const devicePoll = useCallback(
    async (device: DeviceStartResponse, signal: AbortSignal): Promise<string> => {
      const clientId = config.deviceClientId.trim() || config.oauthClientId.trim();
      const broker = trimSlash(config.brokerUrl);
      const endpoint = broker ? `${broker}/device/token` : "https://github.com/login/oauth/access_token";
      let interval = Math.max(device.interval, 5);
      const deadline = Date.now() + device.expires_in * 1000;
      const body = new URLSearchParams({
        client_id: clientId,
        device_code: device.device_code,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      });

      while (!signal.aborted && Date.now() < deadline) {
        await sleep(interval * 1000);
        if (signal.aborted) throw new Error("cancelled");
        let data: { access_token?: string; error?: string; error_description?: string };
        try {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
            body,
            signal,
          });
          data = (await response.json()) as typeof data;
        } catch {
          if (signal.aborted) throw new Error("cancelled");
          throw new Error(broker ? "c.offline" : "auth.broker.need");
        }
        if (data.access_token) {
          await applyToken(data.access_token, "device");
          return data.access_token;
        }
        if (data.error === "authorization_pending") continue;
        if (data.error === "slow_down") {
          interval += 5;
          continue;
        }
        if (data.error === "device_flow_disabled") throw new Error("auth.device.disabled");
        if (data.error === "access_denied") throw new Error("auth.device.denied");
        if (data.error === "expired_token") throw new Error("auth.device.expired");
        throw new Error(data.error_description || data.error || "c.error");
      }
      throw new Error("auth.device.expired");
    },
    [applyToken, config.brokerUrl, config.deviceClientId, config.oauthClientId],
  );

  /* ---------------- OAuth web flow + PKCE ---------------- */
  const oauthRedirectUri = useCallback(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}${withBase("/auth/callback")}/`;
  }, []);

  const oauthStart = useCallback(() => {
    const clientId = config.oauthClientId.trim() || config.deviceClientId.trim();
    if (!clientId) throw new Error("auth.needClientId");
    const broker = trimSlash(config.brokerUrl);
    if (!broker) throw new Error("auth.broker.need");
    void (async () => {
      const { verifier, challenge } = await createPkce();
      const state = randomId("st");
      const redirectUri = oauthRedirectUri();
      try {
        window.sessionStorage.setItem(OAUTH_KEY, JSON.stringify({ verifier, state, redirectUri }));
      } catch {
        /* ignore */
      }
      const url = new URL("https://github.com/login/oauth/authorize");
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("scope", DEFAULT_SCOPES);
      url.searchParams.set("state", state);
      url.searchParams.set("code_challenge", challenge);
      url.searchParams.set("code_challenge_method", "S256");
      url.searchParams.set("allow_signup", "true");
      window.location.assign(url.toString());
    })();
  }, [config.brokerUrl, config.deviceClientId, config.oauthClientId, oauthRedirectUri]);

  const completeOAuthCallback = useCallback(
    async (code: string, state: string) => {
      const raw = (() => {
        try {
          return window.sessionStorage.getItem(OAUTH_KEY);
        } catch {
          return null;
        }
      })();
      const stored = raw ? (JSON.parse(raw) as { verifier: string; state: string; redirectUri: string }) : null;
      if (!stored || stored.state !== state) throw new Error("auth.oauth.state");
      const broker = trimSlash(config.brokerUrl);
      if (!broker) throw new Error("auth.broker.need");
      const clientId = config.oauthClientId.trim() || config.deviceClientId.trim();
      const response = await fetch(`${broker}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          code,
          code_verifier: stored.verifier,
          redirect_uri: stored.redirectUri,
        }),
      }).catch(() => {
        throw new Error("c.offline");
      });
      const data = (await response.json().catch(() => ({}))) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!data.access_token) throw new Error(data.error_description || data.error || "c.error");
      await applyToken(data.access_token, "oauth");
      try {
        window.sessionStorage.removeItem(OAUTH_KEY);
      } catch {
        /* ignore */
      }
    },
    [applyToken, config.brokerUrl, config.deviceClientId, config.oauthClientId],
  );

  /* ---------------- Supabase auth ---------------- */
  const supabaseClient = useCallback(async () => {
    const url = config.supabaseUrl.trim();
    const anon = config.supabaseAnon.trim();
    if (!url || !anon) throw new Error("auth.supabase.missing");
    const { createClient } = await import("@supabase/supabase-js");
    return createClient(url, anon, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: "gitshit-supabase-auth",
        flowType: "pkce",
      },
    });
  }, [config.supabaseAnon, config.supabaseUrl]);

  const supabaseStart = useCallback(async () => {
    const client = await supabaseClient();
    try {
      window.sessionStorage.setItem(SUPABASE_PENDING_KEY, "1");
    } catch {
      /* ignore */
    }
    const redirectTo = `${window.location.origin}${withBase("/auth/callback")}/`;
    const { error: supaError } = await client.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo, scopes: DEFAULT_SCOPES },
    });
    if (supaError) throw new Error(supaError.message);
  }, [supabaseClient]);

  const completeSupabaseCallback = useCallback(async () => {
    const client = await supabaseClient();
    let session = (await client.auth.getSession()).data.session;
    if (!session) {
      for (let attempt = 0; attempt < 12 && !session; attempt += 1) {
        await sleep(400);
        session = (await client.auth.getSession()).data.session;
      }
    }
    if (!session) throw new Error("auth.oauth.state");
    const providerToken = session.provider_token ?? (session as unknown as { provider_token?: string }).provider_token;
    if (!providerToken) throw new Error("auth.oauth.state");
    await applyToken(providerToken, "supabase");
    try {
      window.sessionStorage.removeItem(SUPABASE_PENDING_KEY);
    } catch {
      /* ignore */
    }
  }, [applyToken, supabaseClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      method,
      user,
      repos,
      loading,
      busy,
      error,
      scopes,
      rate,
      config,
      updateConfig,
      signInWithPat,
      signInWithToken,
      signOut,
      refreshUser,
      refreshRepos,
      refreshRate,
      deviceStart,
      devicePoll,
      oauthStart,
      oauthRedirectUri,
      completeOAuthCallback,
      supabaseStart,
      completeSupabaseCallback,
      clearError: () => setError(null),
      setError,
    }),
    [
      token, method, user, repos, loading, busy, error, scopes, rate, config, updateConfig,
      signInWithPat, signInWithToken, signOut, refreshUser, refreshRepos, refreshRate,
      deviceStart, devicePoll, oauthStart, oauthRedirectUri, completeOAuthCallback,
      supabaseStart, completeSupabaseCallback,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

export { SUPABASE_PENDING_KEY };
