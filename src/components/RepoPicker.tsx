"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { GitBranch, Lock } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { listBranches, type GhBranch } from "@/lib/github";
import { cn } from "@/lib/utils";
import { Select, Spinner } from "./ui";

export type RepoSelection = { owner: string; repo: string; branch: string };

export function RepoPicker({
  value,
  onChange,
  className,
  allowBranch = true,
  disabled = false,
}: {
  value: RepoSelection;
  onChange: (next: RepoSelection) => void;
  className?: string;
  allowBranch?: boolean;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const { token, repos } = useAuth();
  const [branches, setBranches] = useState<GhBranch[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const requestedRef = useRef<string>("");

  const pushable = useMemo(
    () =>
      repos
        .filter((repo) => !repo.archived && (repo.permissions ? repo.permissions.push !== false : true))
        .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    [repos],
  );

  const currentKey = value.owner && value.repo ? `${value.owner}/${value.repo}` : "";

  useEffect(() => {
    if (!token || !currentKey) {
      setBranches([]);
      return;
    }
    if (requestedRef.current === currentKey) return;
    requestedRef.current = currentKey;
    let cancelled = false;
    setLoadingBranches(true);
    listBranches(token, value.owner, value.repo)
      .then((list) => {
        if (cancelled) return;
        setBranches(list);
      })
      .catch(() => {
        if (!cancelled) setBranches([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingBranches(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, currentKey, value.owner, value.repo]);

  const selectedBranch = useMemo(() => {
    if (!value.branch) return "";
    if (branches.length === 0) return value.branch;
    return branches.some((branch) => branch.name === value.branch) ? value.branch : branches[0]?.name ?? "";
  }, [branches, value.branch]);

  const handleRepoChange = (fullName: string) => {
    const found = pushable.find((repo) => repo.full_name === fullName);
    if (!found) {
      onChange({ owner: "", repo: "", branch: "" });
      return;
    }
    const next: RepoSelection = { owner: found.owner.login, repo: found.name, branch: found.default_branch };
    onChange(next);
    if (token) {
      requestedRef.current = `${found.owner.login}/${found.name}`;
      setLoadingBranches(true);
      listBranches(token, found.owner.login, found.name)
        .then((list) => {
          setBranches(list);
          if (list.length > 0 && !list.some((branch) => branch.name === next.branch)) {
            onChange({ ...next, branch: list[0].name });
          }
        })
        .catch(() => setBranches([]))
        .finally(() => setLoadingBranches(false));
    }
  };

  const handleBranchChange = (branch: string) => {
    onChange({ ...value, branch });
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="relative min-w-0 flex-1">
        <Select
          value={currentKey}
          onChange={(event) => handleRepoChange(event.target.value)}
          disabled={disabled || pushable.length === 0}
          aria-label={t("ed.repo")}
          className="pe-8"
        >
          {pushable.length === 0 ? <option value="">{t("ed.noRepos")}</option> : null}
          {!currentKey && pushable.length > 0 ? <option value="">{t("ed.pickRepo")}</option> : null}
          {pushable.map((repo) => (
            <option key={repo.id} value={repo.full_name}>
              {repo.private ? "🔒 " : ""}
              {repo.full_name}
            </option>
          ))}
        </Select>
      </div>
      {allowBranch ? (
        <div className="relative w-full min-w-0 sm:w-56">
          <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-slate-400">
            {loadingBranches ? <Spinner size={13} /> : <GitBranch size={13} />}
          </span>
          <Select
            value={selectedBranch}
            onChange={(event) => handleBranchChange(event.target.value)}
            disabled={disabled || !currentKey || branches.length === 0}
            aria-label={t("c.branch")}
            className="ps-9"
          >
            {branches.length === 0 ? <option value={value.branch}>{value.branch || t("ed.pickBranch")}</option> : null}
            {branches.map((branch) => (
              <option key={branch.name} value={branch.name}>
                {branch.name}
                {branch.name === "main" || branch.name === "master" ? "" : ""}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
      {currentKey && pushable.find((repo) => repo.full_name === currentKey)?.private ? (
        <span className="chip chip-amber">
          <Lock size={11} /> {t("c.private")}
        </span>
      ) : null}
    </div>
  );
}
