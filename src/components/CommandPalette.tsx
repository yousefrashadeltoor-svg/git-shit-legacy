"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CornerDownLeft, GitBranch, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { listUserRepos } from "@/lib/github";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import type { GHRepo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FileIcon } from "./FileIcon";

interface Item {
  id: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const token = useApp((s) => s.token);
  const recents = useApp((s) => s.recents);
  const [query, setQuery] = useState("");
  const [repos, setRepos] = useState<GHRepo[] | null>(null);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setCursor(0);
    setTimeout(() => inputRef.current?.focus(), 30);
    if (token && repos === null) {
      listUserRepos()
        .then(setRepos)
        .catch(() => setRepos([]));
    }
  }, [open, token, repos]);

  const pages = useMemo(
    () => [
      { href: "/", key: "common.home", icon: "🏠" },
      { href: "/repos", key: "common.repositories", icon: "📚" },
      { href: "/workspace", key: "editor.title", icon: "🧩" },
      { href: "/explore", key: "common.explore", icon: "🧭" },
      { href: "/notifications", key: "common.notifications", icon: "🔔" },
      { href: "/profile", key: "common.profile", icon: "👤" },
      { href: "/settings", key: "common.settings", icon: "⚙️" },
      { href: "/login", key: "common.signIn", icon: "🔑" },
    ],
    [],
  );

  const items = useMemo<Item[]>(() => {
    const go = (href: string) => {
      onClose();
      router.push(href);
    };
    const pageItems: Item[] = pages.map((p) => ({
      id: `page:${p.href}`,
      label: t(p.key),
      hint: p.href,
      icon: <span className="text-base leading-none">{p.icon}</span>,
      run: () => go(p.href),
    }));

    const recentItems: Item[] = recents.map((r) => ({
      id: `recent:${r.owner}/${r.name}`,
      label: `${r.owner}/${r.name}`,
      hint: t("home.recent"),
      icon: <FileIcon path="README.md" size={16} />,
      run: () => go(`/repo?o=${encodeURIComponent(r.owner)}&r=${encodeURIComponent(r.name)}`),
    }));

    const repoItems: Item[] = (repos ?? []).slice(0, 200).map((repo) => ({
      id: `repo:${repo.full_name}`,
      label: repo.full_name,
      hint: repo.private ? t("common.private") : t("common.public"),
      icon: <GitBranch className="size-4 text-accent" />,
      run: () => go(`/repo?o=${encodeURIComponent(repo.owner.login)}&r=${encodeURIComponent(repo.name)}`),
    }));

    const all = [...pageItems, ...recentItems, ...repoItems];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 24);
    return all
      .filter((item) => item.label.toLowerCase().includes(q) || (item.hint ?? "").toLowerCase().includes(q))
      .slice(0, 40);
  }, [pages, recents, repos, query, t, router, onClose]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setCursor((c) => Math.min(c + 1, Math.max(items.length - 1, 0)));
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setCursor((c) => Math.max(c - 1, 0));
      }
      if (e.key === "Enter") {
        e.preventDefault();
        items[cursor]?.run();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, items, cursor, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[300] flex items-start justify-center p-4 pt-[12vh]">
          <motion.div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
          >
            <div className="flex items-center gap-2 border-b border-line px-4">
              <Search className="size-4 text-faint" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("cmd.placeholder")}
                className="h-12 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-faint"
              />
              <kbd className="hidden rounded border border-line px-1.5 py-0.5 text-[10px] text-faint sm:block">esc</kbd>
            </div>
            <div className="gs-scroll max-h-[52vh] overflow-y-auto p-2">
              {items.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-faint">{t("common.empty")}</p>
              ) : (
                items.map((item, index) => (
                  <button
                    key={item.id}
                    onMouseEnter={() => setCursor(index)}
                    onClick={item.run}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm transition-colors",
                      index === cursor ? "bg-accent/12 text-fg" : "text-muted hover:bg-elev",
                    )}
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-elev">{item.icon}</span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.hint ? <span className="hidden truncate text-[11px] text-faint sm:block">{item.hint}</span> : null}
                    {index === cursor ? <CornerDownLeft className="size-3.5 shrink-0 text-accent" /> : <ArrowRight className="size-3.5 shrink-0 text-faint" />}
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
