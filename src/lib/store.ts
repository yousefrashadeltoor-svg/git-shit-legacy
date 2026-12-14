"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { GHUser } from "./types";

export type AuthMethod = "pat" | "oauth" | "device" | "supabase";

export interface AppSettings {
  lang: "en" | "ar";
  theme: "dark" | "light";
  oauthClientId: string;
  oauthClientSecret: string;
  deviceClientId: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  proxyBase: string;
  showHiddenFiles: boolean;
}

export interface RecentRepo {
  owner: string;
  name: string;
  at: number;
}

export interface RateInfo {
  remaining: number;
  limit: number;
  reset: number;
}

function initialLang(): "en" | "ar" {
  if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("ar")) return "ar";
  return "en";
}

export const DEFAULT_SETTINGS: AppSettings = {
  lang: initialLang(),
  theme: "dark",
  oauthClientId: "",
  oauthClientSecret: "",
  deviceClientId: "",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  proxyBase: "",
  showHiddenFiles: true,
};

interface AppState {
  token: string | null;
  method: AuthMethod | null;
  user: GHUser | null;
  settings: AppSettings;
  recents: RecentRepo[];
  rate: RateInfo | null;
  setAuth: (token: string, method: AuthMethod, user: GHUser) => void;
  setUser: (user: GHUser) => void;
  signOut: () => void;
  patchSettings: (patch: Partial<AppSettings>) => void;
  addRecent: (owner: string, name: string) => void;
  setRate: (rate: RateInfo | null) => void;
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      token: null,
      method: null,
      user: null,
      settings: DEFAULT_SETTINGS,
      recents: [],
      rate: null,
      setAuth: (token, method, user) => set({ token, method, user }),
      setUser: (user) => set({ user }),
      signOut: () => set({ token: null, method: null, user: null, rate: null }),
      patchSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      addRecent: (owner, name) =>
        set((s) => {
          const rest = s.recents.filter((r) => !(r.owner === owner && r.name === name));
          return { recents: [{ owner, name, at: Date.now() }, ...rest].slice(0, 12) };
        }),
      setRate: (rate) => set({ rate }),
    }),
    {
      name: "gitshit:v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        token: s.token,
        method: s.method,
        user: s.user,
        settings: s.settings,
        recents: s.recents,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        return {
          ...current,
          ...p,
          settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) },
        };
      },
    },
  ),
);

export function currentLang(): "en" | "ar" {
  return useApp.getState().settings.lang;
}
