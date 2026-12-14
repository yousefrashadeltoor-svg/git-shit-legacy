"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, GitBranch, Globe, Home, Languages, LogIn, Moon, Search, Settings, Sun, User } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { listNotifications } from "@/lib/github";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./CommandPalette";

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="relative flex size-9 items-center justify-center rounded-xl bg-[linear-gradient(135deg,var(--gs-accent),var(--gs-accent2))] shadow-lg shadow-accent/30">
        <GitBranch className="size-5 text-white" strokeWidth={2.4} />
      </span>
      {compact ? null : (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-extrabold tracking-tight text-fg">
            Git <span className="text-gradient">Shit</span>
          </span>
          <span className="mt-0.5 hidden text-[10px] font-medium text-faint sm:block">easy mode · github</span>
        </span>
      )}
    </span>
  );
}

function Splash() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-5">
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="animate-pulse-ring rounded-2xl"
      >
        <span className="flex size-16 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--gs-accent),var(--gs-accent2))] shadow-2xl shadow-accent/40">
          <GitBranch className="size-8 text-white" strokeWidth={2.4} />
        </span>
      </motion.div>
      <div className="text-center">
        <p className="text-lg font-extrabold tracking-tight text-fg">
          Git <span className="text-gradient">Shit</span>
        </p>
        <p className="mt-1 text-xs text-faint">starting up…</p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return <Shell mounted={mounted}>{children}</Shell>;
}

function Shell({ mounted, children }: { mounted: boolean; children: ReactNode }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const token = useApp((s) => s.token);
  const user = useApp((s) => s.user);
  const theme = useApp((s) => s.settings.theme);
  const patchSettings = useApp((s) => s.patchSettings);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!token) {
      setUnread(0);
      return;
    }
    let alive = true;
    const run = async () => {
      try {
        const list = await listNotifications(false);
        if (alive) setUnread(list.filter((n) => n.unread).length);
      } catch {
        /* token may not include the notifications scope — silently ignore */
      }
    };
    run();
    const id = window.setInterval(run, 120000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [token, pathname]);

  const dockItems: { href: string; label: string; icon: ReactNode; badge?: number }[] = [
    { href: "/", label: t("common.home"), icon: <Home className="size-[18px]" /> },
    { href: "/repos", label: t("common.repositories"), icon: <GitBranch className="size-[18px]" /> },
    { href: "/workspace", label: t("common.workspace"), icon: <span className="text-[15px] leading-none">🧩</span> },
    { href: "/explore", label: t("common.explore"), icon: <Globe className="size-[18px]" /> },
    { href: "/notifications", label: t("common.notifications"), icon: <Bell className="size-[18px]" />, badge: unread },
    { href: "/profile", label: t("common.profile"), icon: <User className="size-[18px]" /> },
    { href: "/settings", label: t("common.settings"), icon: <Settings className="size-[18px]" /> },
  ];

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className="relative flex min-h-screen flex-col">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 start-1/4 size-[520px] rounded-full bg-accent/20 blur-[120px] animate-float" />
        <div className="absolute -bottom-52 end-0 size-[460px] rounded-full bg-accent2/15 blur-[130px] animate-float [animation-delay:-4s]" />
        <div className="absolute inset-x-0 top-0 h-[420px] grid-bg opacity-60" />
      </div>

      <header className="sticky top-0 z-40 border-b border-line glass">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-2 px-3 sm:px-6">
          <Link href="/" className="shrink-0 transition-transform hover:scale-[1.02]">
            <Logo />
          </Link>

          <button
            onClick={() => setPaletteOpen(true)}
            className="ms-auto flex h-9 items-center gap-2 rounded-xl border border-line bg-surface/70 px-3 text-xs text-faint transition-colors hover:border-line2 hover:text-muted sm:ms-6 sm:w-72"
          >
            <Search className="size-4" />
            <span className="hidden truncate sm:block">{t("explore.placeholder")}</span>
            <kbd className="ms-auto hidden rounded border border-line px-1.5 py-0.5 text-[10px] sm:block">⌘K</kbd>
          </button>

          <div className="ms-auto flex items-center gap-1 sm:ms-0">
            <Link
              href="/notifications"
              className="relative flex size-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-elev hover:text-fg"
              title={t("common.notifications")}
            >
              <Bell className="size-[18px]" />
              {unread > 0 ? (
                <span className="absolute end-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold leading-4 text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </Link>
            <button
              onClick={() => patchSettings({ lang: lang === "ar" ? "en" : "ar" })}
              className="flex size-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-elev hover:text-fg"
              title={t("common.language")}
            >
              <Languages className="size-[18px]" />
            </button>
            <button
              onClick={() => patchSettings({ theme: theme === "dark" ? "light" : "dark" })}
              className="flex size-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-elev hover:text-fg"
              title={t("common.theme")}
            >
              {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
            </button>

            {token && user ? (
              <button
                onClick={() => router.push("/profile")}
                className="ms-1 flex items-center gap-2 rounded-xl border border-line bg-surface/70 p-1 pe-3 transition-colors hover:border-line2"
                title={user.login}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={user.avatar_url} alt={user.login} className="size-7 rounded-lg object-cover" />
                <span className="hidden max-w-24 truncate text-xs font-medium text-fg sm:block">{user.login}</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="ms-1 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,var(--gs-accent),var(--gs-accent2))] px-3.5 text-xs font-semibold text-white shadow-lg shadow-accent/25 transition-transform hover:scale-[1.03]"
              >
                <LogIn className="size-4" />
                {t("common.signIn")}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 pb-32 pt-6 sm:px-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={mounted ? pathname : "splash"}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {mounted ? children : <Splash />}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="pointer-events-none fixed inset-x-0 bottom-3 z-50 flex justify-center px-3">
        <div className="pointer-events-auto hide-scroll flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-line glass p-1.5 shadow-2xl shadow-black/20">
          {dockItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={cn(
                  "relative flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-medium transition-colors",
                  active ? "text-white" : "text-muted hover:bg-elev hover:text-fg",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="dock-active"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 -z-10 rounded-xl bg-[linear-gradient(135deg,var(--gs-accent),var(--gs-accent2))] shadow-lg shadow-accent/30"
                  />
                ) : null}
                <span className="relative flex items-center">
                  {item.icon}
                  {item.badge ? (
                    <span className="absolute -end-1.5 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold leading-4 text-white">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  ) : null}
                </span>
                {active ? <span className="whitespace-nowrap">{item.label}</span> : null}
              </Link>
            );
          })}
        </div>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
