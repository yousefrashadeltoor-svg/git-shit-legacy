"use client";

import { useState } from "react";
import {
  Binary,
  File as FileGeneric,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileJson,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  FolderOpen,
  Type as TypeIcon,
  type LucideIcon,
} from "lucide-react";
import { baseName, cn, extOf } from "./utils";
import { kindOf } from "./filetypes";

/** Official brand logos served by the Simple Icons CDN. Slugs are verified. */
const BRAND: Record<string, { slug: string; color: string }> = {
  js: { slug: "javascript", color: "F7DF1E" },
  mjs: { slug: "javascript", color: "F7DF1E" },
  cjs: { slug: "javascript", color: "F7DF1E" },
  jsx: { slug: "react", color: "61DAFB" },
  ts: { slug: "typescript", color: "3178C6" },
  tsx: { slug: "react", color: "61DAFB" },
  html: { slug: "html5", color: "E34F26" },
  htm: { slug: "html5", color: "E34F26" },
  xhtml: { slug: "html5", color: "E34F26" },
  css: { slug: "css", color: "663399" },
  scss: { slug: "sass", color: "CF649A" },
  sass: { slug: "sass", color: "CF649A" },
  less: { slug: "less", color: "1D365D" },
  vue: { slug: "vuedotjs", color: "4FC08D" },
  svelte: { slug: "svelte", color: "FF3E00" },
  astro: { slug: "astro", color: "BC52EE" },
  py: { slug: "python", color: "3776AB" },
  pyi: { slug: "python", color: "3776AB" },
  rb: { slug: "ruby", color: "CC342D" },
  go: { slug: "go", color: "00ADD8" },
  rs: { slug: "rust", color: "DEA584" },
  c: { slug: "c", color: "A8B9CC" },
  h: { slug: "c", color: "A8B9CC" },
  cpp: { slug: "cplusplus", color: "00599C" },
  cc: { slug: "cplusplus", color: "00599C" },
  hpp: { slug: "cplusplus", color: "00599C" },
  cxx: { slug: "cplusplus", color: "00599C" },
  cs: { slug: "dotnet", color: "512BD4" },
  java: { slug: "openjdk", color: "E76F00" },
  kt: { slug: "kotlin", color: "7F52FF" },
  kts: { slug: "kotlin", color: "7F52FF" },
  scala: { slug: "scala", color: "DC322F" },
  swift: { slug: "swift", color: "F05138" },
  dart: { slug: "dart", color: "0175C2" },
  lua: { slug: "lua", color: "2C2D72" },
  r: { slug: "r", color: "276DC3" },
  jl: { slug: "julia", color: "9558B2" },
  ex: { slug: "elixir", color: "4B275F" },
  exs: { slug: "elixir", color: "4B275F" },
  erl: { slug: "erlang", color: "A90533" },
  hs: { slug: "haskell", color: "5D4F85" },
  clj: { slug: "clojure", color: "5881D8" },
  zig: { slug: "zig", color: "F7A41D" },
  sol: { slug: "solidity", color: "B8B8FF" },
  php: { slug: "php", color: "777BB4" },
  pl: { slug: "perl", color: "39457E" },
  sh: { slug: "gnubash", color: "4EAA25" },
  bash: { slug: "gnubash", color: "4EAA25" },
  zsh: { slug: "gnubash", color: "4EAA25" },
  md: { slug: "markdown", color: "E6ECFF" },
  mdx: { slug: "markdown", color: "E6ECFF" },
  markdown: { slug: "markdown", color: "E6ECFF" },
  yml: { slug: "yaml", color: "CB171E" },
  yaml: { slug: "yaml", color: "CB171E" },
  toml: { slug: "toml", color: "9C4221" },
  dockerfile: { slug: "docker", color: "2496ED" },
  docker: { slug: "docker", color: "2496ED" },
  gitignore: { slug: "git", color: "F05032" },
  gitattributes: { slug: "git", color: "F05032" },
  git: { slug: "git", color: "F05032" },
  npm: { slug: "npm", color: "CB3837" },
  pnpm: { slug: "pnpm", color: "F69220" },
  yarn: { slug: "yarn", color: "2C8EBB" },
  graphql: { slug: "graphql", color: "E10098" },
  gql: { slug: "graphql", color: "E10098" },
  prisma: { slug: "prisma", color: "8EA0FF" },
  ipynb: { slug: "jupyter", color: "F37626" },
  tex: { slug: "latex", color: "008080" },
  tf: { slug: "terraform", color: "7B42BC" },
  hcl: { slug: "terraform", color: "7B42BC" },
  cmake: { slug: "cmake", color: "064F8C" },
  makefile: { slug: "make", color: "6D00CC" },
  nginx: { slug: "nginx", color: "009639" },
  vue2: { slug: "vuedotjs", color: "4FC08D" },
  json: { slug: "json", color: "B8C4D9" },
  sql: { slug: "mysql", color: "4479A1" },
  lock: { slug: "npm", color: "CB3837" },
  svg: { slug: "w3c", color: "E6ECFF" },
};

const SPECIAL_FILENAMES: Record<string, { slug: string; color: string }> = {
  "package.json": { slug: "npm", color: "CB3837" },
  "package-lock.json": { slug: "npm", color: "CB3837" },
  "pnpm-lock.yaml": { slug: "pnpm", color: "F69220" },
  "yarn.lock": { slug: "yarn", color: "2C8EBB" },
  "tsconfig.json": { slug: "typescript", color: "3178C6" },
  "dockerfile": { slug: "docker", color: "2496ED" },
  "docker-compose.yml": { slug: "docker", color: "2496ED" },
  "makefile": { slug: "make", color: "6D00CC" },
  "vite.config.ts": { slug: "vite", color: "646CFF" },
  "vite.config.js": { slug: "vite", color: "646CFF" },
  "next.config.js": { slug: "nextdotjs", color: "E6ECFF" },
  "next.config.ts": { slug: "nextdotjs", color: "E6ECFF" },
  "next.config.mjs": { slug: "nextdotjs", color: "E6ECFF" },
  "tailwind.config.js": { slug: "tailwindcss", color: "06B6D4" },
  "tailwind.config.ts": { slug: "tailwindcss", color: "06B6D4" },
  "requirements.txt": { slug: "python", color: "3776AB" },
  "pyproject.toml": { slug: "python", color: "3776AB" },
  "cargo.toml": { slug: "rust", color: "DEA584" },
  "go.mod": { slug: "go", color: "00ADD8" },
  "gemfile": { slug: "ruby", color: "CC342D" },
  "composer.json": { slug: "php", color: "777BB4" },
  "pubspec.yaml": { slug: "dart", color: "0175C2" },
};

export function brandFor(name: string): { slug: string; color: string } | null {
  const lower = baseName(name).toLowerCase();
  if (SPECIAL_FILENAMES[lower]) return SPECIAL_FILENAMES[lower];
  if (lower.startsWith(".env")) return null;
  if (lower.includes(".config.") || lower.includes(".d.")) {
    const before = lower.split(".config.")[0];
    if (before && BRAND[before]) return BRAND[before];
  }
  const ext = extOf(name);
  return BRAND[ext] ?? null;
}

const KIND_ICON: Record<string, { Icon: LucideIcon; className: string }> = {
  image: { Icon: FileImage, className: "text-sky-300" },
  svg: { Icon: FileImage, className: "text-pink-300" },
  video: { Icon: FileVideo, className: "text-fuchsia-300" },
  audio: { Icon: FileAudio, className: "text-emerald-300" },
  pdf: { Icon: FileText, className: "text-rose-300" },
  markdown: { Icon: FileText, className: "text-violet-300" },
  html: { Icon: FileCode2, className: "text-orange-300" },
  json: { Icon: FileJson, className: "text-amber-300" },
  csv: { Icon: FileSpreadsheet, className: "text-emerald-300" },
  code: { Icon: FileCode2, className: "text-sky-300" },
  text: { Icon: FileText, className: "text-slate-300" },
  archive: { Icon: FileArchive, className: "text-yellow-300" },
  font: { Icon: TypeIcon, className: "text-indigo-300" },
  office: { Icon: FileSpreadsheet, className: "text-blue-300" },
  binary: { Icon: Binary, className: "text-slate-400" },
};

export function FileIcon({
  name,
  size = 16,
  className,
  preferKind = false,
}: {
  name: string;
  size?: number;
  className?: string;
  preferKind?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const brand = preferKind ? null : brandFor(name);

  if (brand && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`https://cdn.simpleicons.org/${brand.slug}/${brand.color}`}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={cn("shrink-0 select-none", className)}
        style={{ width: size, height: size }}
        draggable={false}
      />
    );
  }

  const kind = kindOf(name);
  const entry = KIND_ICON[kind] ?? { Icon: FileGeneric, className: "text-slate-400" };
  const Icon = entry.Icon;
  return <Icon size={size} className={cn("shrink-0", entry.className, className)} aria-hidden />;
}

export function FolderGlyph({ open = false, size = 16, className }: { open?: boolean; size?: number; className?: string }) {
  const Icon = open ? FolderOpen : Folder;
  return <Icon size={size} className={cn("shrink-0 text-amber-300/90", className)} aria-hidden />;
}
