"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "./store";

/** Tiny fetch helper that gives pages loading/error/refresh semantics. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], options: { enabled?: boolean } = {}) {
  const { enabled = true } = options;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const counter = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  const refresh = useCallback(async () => {
    const ticket = ++counter.current;
    setLoading(true);
    setError(null);
    try {
      const result = await run();
      if (ticket === counter.current) {
        setData(result);
        setLoading(false);
      }
      return result;
    } catch (e) {
      if (ticket === counter.current) {
        setError(e);
        setLoading(false);
      }
      return null;
    }
  }, [run]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void refresh();
  }, [enabled, refresh]);

  return { data, error, loading, refresh, setData };
}

export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/** Reads the query string on the client without needing Suspense boundaries. */
export function useQueryState() {
  const [params, setParams] = useState<URLSearchParams | null>(null);
  useEffect(() => {
    const sync = () => setParams(new URLSearchParams(window.location.search));
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  return params;
}

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = useCallback(async (text: string, key?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key ?? text);
      setTimeout(() => setCopied(null), 1500);
      return true;
    } catch {
      return false;
    }
  }, []);
  return { copied, copy };
}

export function useTheme() {
  const theme = useApp((s) => s.settings.theme);
  return theme;
}
