"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  BookMarked,
  Code2,
  Compass,
  GitBranch,
  Globe,
  Home,
  Search,
  Settings,
  SquareTerminal,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { listNotifications } from "@/lib/github";
import { cn } from "@/lib/utils";
import { Avatar } from "./ui";

const NAV = [
  { href: "/", key: "nav.home", Icon: Home },
  { href: "/repos", key: "nav.repos", Icon: BookMarked },
  { href: "/workspace", key: "nav.editor", Icon: Code2 },
  { href: "/code", key: "nav.repoEditor", Icon: SquareTerminal },
  { href: "/notifications", key: "nav.notifications", Icon: Bell },
  { href: "/explore", key: "nav.explore", Icon: Compass },
  { href: "/profile", key: "nav.profile", Icon: UserRound },
  { href: "/settings", key: "nav.settings", Icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, lang, toggle } = useI18n();
  const { token, user, loading } = useAuth();
  const [unread, setUnread] = useState(0);
  const [query, setQuery] = useState("");

  const normalized = (pathname ?? "/").replace(/\/+$/, "") || "/";

  useEffect(() => {
    if (!token) {
      setUnread(0);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const items = await listNotifications(token);
        if (!cancelled) setUnread(items.filter((item) => item.unread).length);
      } catch {
        /* ignore polling errors */
      }
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [token, normalized]);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    router.push(`/explore?q=${encodeURIComponent(value)}`);
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#05060b]/75 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1440px] items-center gap-3 px-3 py-2.5 sm:px-5 lg:px-8">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5">
            <span className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500 via-indigo-500 to-cyan-400 shadow-[0_10px_30px_-8px_rgba(99,102,241,0.9)]">
              <GitBranch size={20} className="text-white" />
              <span className="absolute inset-0 bg-white/0 transition group-hover:bg-white/10" />
            </span>
            <span className="hidden flex-col leading-none sm:flex">
              <span className="gradient-text text-lg font-extrabold tracking-tight">Git Shit</span>
              <span className="mt-0.5 text-[0.62rem] font-medium text-slate-400">{t("app.tagline")}</span>
            </span>
          </Link>

          <form onSubmit={onSearch} className="relative mx-auto hidden w-full max-w-md items-center md:flex">
            <Search size={15} className="pointer-events-none absolute inset-inline-start-3 text-slate-400" style={{ insetInlineStart: 12 }} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("c.searchPlaceholder")}
              className="input w-full rounded-full bg-white/[0.04] ps-9"
              aria-label={t("c.search")}
            />
          </form>

          <div className="ms-auto flex items-center gap-1.5 md:ms-0">
            <button
              type="button"
              onClick={toggle}
              className="btn btn-sm btn-ghost"
              title={lang === "ar" ? "Switch to English" : "التبديل إلى العربية"}
            >
              <Globe size={15} />
              <span className="text-[0.72rem] font-bold">{lang === "ar" ? "AR" : "EN"}</span>
            </button>

            <Link
              href="/notifications"
              className="btn btn-icon btn-ghost relative"
              aria-label={t("nav.notifications")}
              title={t("nav.notifications")}
            >
              <Bell size={18} />
              {unread > 0 ? (
                <span className="absolute -top-0.5 -end-0.5 grid h-4.5 min-w-[18px] place-items-center rounded-full bg-gradient-to-br from-rose-500 to-orange-500 px-1 text-[0.62rem] font-bold text-white shadow" style={{ height: 18 }}>
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </Link>

            {token && user ? (
              <Link href="/profile" className="ms-1 flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pe-3 ps-1 transition hover:border-violet-400/40 hover:bg-white/[0.08]">
                <Avatar src={user.avatar_url} name={user.login} size={28} />
                <span className="hidden max-w-[110px] truncate text-[0.78rem] font-semibold text-slate-200 sm:block">{user.login}</span>
              </Link>
            ) : loading ? (
              <span className="skeleton h-8 w-24 rounded-full" />
            ) : (
              <Link href="/" className="btn btn-primary btn-sm">
                {t("c.signIn")}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-[1440px] flex-1 px-3 pb-44 pt-5 sm:px-5 lg:px-8">
        <motion.div
          key={normalized}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </main>

      <nav className="pointer-events-none fixed inset-x-0 bottom-3 z-50 flex justify-center px-2 safe-bottom sm:bottom-5">
        <div className="glass pointer-events-auto flex max-w-[calc(100vw-1rem)] items-center gap-0.5 overflow-x-auto rounded-[28px] p-1.5 shadow-[0_26px_70px_-18px_rgba(0,0,0,0.95)] no-scrollbar">
          {NAV.map(({ href, key, Icon }) => {
            const active = normalized === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-w-[60px] shrink-0 flex-col items-center gap-1 rounded-[22px] px-3 py-2 text-[0.62rem] font-bold transition-colors sm:min-w-[68px]",
                  active ? "text-white" : "text-slate-400 hover:text-slate-100",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="dock-pill"
                    className="absolute inset-0 rounded-[22px] bg-gradient-to-br from-violet-500/35 via-indigo-500/25 to-cyan-400/20 ring-1 ring-violet-400/40"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                ) : null}
                <span className="relative z-10">
                  <Icon size={19} strokeWidth={active ? 2.4 : 1.9} />
                  {key === "nav.notifications" && unread > 0 ? (
                    <span className="absolute -top-1 -end-1.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-gradient-to-br from-rose-500 to-orange-500 px-1 text-[0.55rem] font-bold text-white">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </span>
                <span className="relative z-10 max-w-[74px] truncate leading-none">{t(key)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
