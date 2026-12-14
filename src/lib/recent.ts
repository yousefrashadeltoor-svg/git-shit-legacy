export type RecentRepo = { owner: string; repo: string; branch?: string; at: number };

const KEY = "gitshit:recent-repos";
const MAX = 8;

export function getRecentRepos(): RecentRepo[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentRepo[];
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.owner && item.repo) : [];
  } catch {
    return [];
  }
}

export function pushRecentRepo(entry: Omit<RecentRepo, "at">): RecentRepo[] {
  if (typeof window === "undefined") return [];
  const next = [
    { ...entry, at: Date.now() },
    ...getRecentRepos().filter((item) => !(item.owner === entry.owner && item.repo === entry.repo)),
  ].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function clearRecentRepos(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
