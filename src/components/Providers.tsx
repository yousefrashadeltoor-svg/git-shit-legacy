"use client";

import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { I18nProvider } from "@/lib/i18n";
import { AuthProvider } from "@/lib/auth";
import { PrefsProvider } from "@/lib/prefs";
import { AppShell } from "./AppShell";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <PrefsProvider>
        <AuthProvider>
          <AppShell>{children}</AppShell>
          <Toaster
            position="top-center"
            theme="dark"
            closeButton
            toastOptions={{
              style: {
                background: "rgba(11, 15, 28, 0.96)",
                border: "1px solid rgba(255,255,255,0.12)",
                color: "#e6ecff",
                borderRadius: "1rem",
                backdropFilter: "blur(14px)",
              },
            }}
          />
        </AuthProvider>
      </PrefsProvider>
    </I18nProvider>
  );
}
