"use client";

import { Toaster } from "sonner";
import { useEffect, type ReactNode } from "react";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { getUser, isAuthError } from "@/lib/github";

function ThemeAndSession({ children }: { children: ReactNode }) {
  const theme = useApp((s) => s.settings.theme);
  const token = useApp((s) => s.token);
  const setUser = useApp((s) => s.setUser);
  const signOut = useApp((s) => s.signOut);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // Re-validate the stored token against GitHub every time the app boots.
  useEffect(() => {
    if (!token) return;
    let alive = true;
    getUser(token)
      .then((user) => {
        if (alive) setUser(user);
      })
      .catch((error) => {
        if (alive && isAuthError(error)) signOut();
      });
    return () => {
      alive = false;
    };
  }, [token, setUser, signOut]);

  return <>{children}</>;
}

function DocumentDirection({ children }: { children: ReactNode }) {
  const { lang, dir } = useI18n();
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = dir;
  }, [lang, dir]);
  return <>{children}</>;
}

function ThemedToaster() {
  const theme = useApp((s) => s.settings.theme);
  return <Toaster position="top-center" theme={theme} richColors closeButton toastOptions={{ duration: 3200 }} />;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <DocumentDirection>
        <ThemeAndSession>
          {children}
          <ThemedToaster />
        </ThemeAndSession>
      </DocumentDirection>
    </I18nProvider>
  );
}
