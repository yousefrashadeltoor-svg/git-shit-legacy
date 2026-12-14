import clsx, { type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function extOf(path: string): string {
  const name = basename(path).toLowerCase();
  if (name.startsWith(".") && name.indexOf(".", 1) === -1) return name.slice(1);
  const idx = name.lastIndexOf(".");
  return idx > 0 ? name.slice(idx + 1) : "";
}

export function basename(path: string): string {
  const clean = path.replace(/\/+$/, "");
  const idx = clean.lastIndexOf("/");
  return idx === -1 ? clean : clean.slice(idx + 1);
}

export function dirname(path: string): string {
  const clean = path.replace(/\/+$/, "");
  const idx = clean.lastIndexOf("/");
  return idx === -1 ? "" : clean.slice(0, idx);
}

export function joinPath(...parts: string[]): string {
  return parts
    .filter((p) => p !== undefined && p !== null && p !== "")
    .join("/")
    .replace(/\/{2,}/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
}

/** Normalizes user input such as "a//b/" or "/a" into "a/b". */
export function normalizePath(input: string): string {
  return input
    .replace(/\\/g, "/")
    .split("/")
    .filter((seg) => seg !== "" && seg !== "." )
    .join("/");
}

export function formatBytes(bytes: number | undefined | null, digits = 1): string {
  if (bytes === undefined || bytes === null) return "—";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : value >= 100 ? 0 : digits)} ${units[i]}`;
}

export function timeAgo(date: string | number | Date, lang: "en" | "ar" = "en"): string {
  const then = new Date(date).getTime();
  if (Number.isNaN(then)) return "";
  const diff = then - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(lang === "ar" ? "ar" : "en", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000000],
    ["month", 2592000000],
    ["week", 604800000],
    ["day", 86400000],
    ["hour", 3600000],
    ["minute", 60000],
    ["second", 1000],
  ];
  for (const [unit, ms] of units) {
    if (abs >= ms || unit === "second") {
      return rtf.format(Math.round(diff / ms), unit);
    }
  }
  return "";
}

export function formatDate(date: string | number | Date, lang: "en" | "ar" = "en"): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function compactNumber(n: number, lang: "en" | "ar" = "en"): string {
  return new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export const LANG_COLORS: Record<string, string> = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572A5",
  HTML: "#e34c26",
  CSS: "#563d7c",
  SCSS: "#c6538c",
  Shell: "#89e051",
  Go: "#00ADD8",
  Rust: "#dea584",
  Java: "#b07219",
  "C++": "#f34b7d",
  C: "#555555",
  "C#": "#178600",
  Ruby: "#701516",
  PHP: "#4F5D95",
  Swift: "#F05138",
  Kotlin: "#A97BFF",
  Dart: "#00B4AB",
  Vue: "#41b883",
  Svelte: "#ff3e00",
  Astro: "#ff5a03",
  Lua: "#000080",
  Dockerfile: "#384d54",
  MDX: "#fcb32c",
  "Jupyter Notebook": "#DA5B0B",
  Haskell: "#5e5086",
  Elixir: "#6e4a7e",
  Scala: "#c22d40",
  R: "#198CE7",
  Perl: "#0298c3",
  Makefile: "#427819",
  Nix: "#7e7eff",
  Zig: "#ec915c",
};

export function langColor(name: string | null | undefined): string {
  if (!name) return "#8b95ad";
  return LANG_COLORS[name] ?? "#8b95ad";
}

export type PreviewKind =
  | "image"
  | "svg"
  | "pdf"
  | "video"
  | "audio"
  | "markdown"
  | "html"
  | "code"
  | "csv"
  | "text"
  | "binary";

const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "avif", "tiff", "tif", "heic"];
const VIDEO_EXT = ["mp4", "webm", "mov", "m4v", "ogv", "mkv", "avi"];
const AUDIO_EXT = ["mp3", "wav", "ogg", "oga", "m4a", "flac", "aac", "opus"];
const CODE_EXT = [
  "js", "mjs", "cjs", "jsx", "ts", "tsx", "json", "json5", "jsonc", "css", "scss", "sass", "less", "py", "pyi", "rb", "go",
  "rs", "java", "kt", "kts", "swift", "dart", "php", "c", "h", "cpp", "cc", "cxx", "hpp", "cs", "sh", "bash", "zsh", "fish",
  "bat", "cmd", "ps1", "yml", "yaml", "toml", "ini", "cfg", "conf", "xml", "sql", "graphql", "gql", "proto", "vue", "svelte",
  "astro", "lua", "r", "pl", "ex", "exs", "hs", "clj", "scala", "tf", "tex", "wasm", "diff", "patch", "dockerfile", "gradle",
  "groovy", "makefile", "cmake", "nix", "vim", "zig", "sol", "prisma", "env", "log", "txt", "gitignore", "gitattributes",
  "editorconfig", "lock", "csv", "tsv", "liquid", "hbs", "ejs", "pug", "twig", "coffee", "elm", "jl", "nim", "v",
];
const TEXT_EXT = ["txt", "log", "env", "gitignore", "gitattributes", "editorconfig", "lock", "npmrc", "nvmrc", "license", "mdx", "rmd", "rest", "adoc"];

export function previewKind(path: string): PreviewKind {
  const ext = extOf(path);
  const name = basename(path).toLowerCase();
  if (ext === "svg") return "svg";
  if (IMAGE_EXT.includes(ext)) return "image";
  if (ext === "pdf") return "pdf";
  if (VIDEO_EXT.includes(ext)) return "video";
  if (AUDIO_EXT.includes(ext)) return "audio";
  if (ext === "md" || ext === "markdown" || ext === "mdx") return "markdown";
  if (ext === "html" || ext === "htm") return "html";
  if (ext === "csv" || ext === "tsv") return "csv";
  if (["ipynb"].includes(ext)) return "code";
  if (["doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "exe", "dll", "so", "dmg", "iso", "apk", "jar", "class", "pyc", "bin", "dat", "ttf", "otf", "woff", "woff2", "eot", "sqlite", "db", "psd", "ai", "sketch", "fig", "blend", "epub", "mobi"].includes(ext)) return "binary";
  if (name.startsWith("dockerfile") || name === "makefile" || name.startsWith("readme") || name === "license" || name.startsWith(".env")) return "text";
  if (CODE_EXT.includes(ext)) return "code";
  if (TEXT_EXT.includes(ext)) return "text";
  return "binary";
}

const MONACO_LANG: Record<string, string> = {
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript",
  ts: "typescript", tsx: "typescript", mts: "typescript", cts: "typescript",
  json: "json", json5: "json", jsonc: "json",
  css: "css", scss: "scss", sass: "scss", less: "less",
  html: "html", htm: "html", vue: "html", svelte: "html", astro: "html",
  md: "markdown", markdown: "markdown", mdx: "markdown",
  py: "python", pyi: "python", rb: "ruby", go: "go", rs: "rust", java: "java", kt: "kotlin", kts: "kotlin",
  swift: "swift", dart: "dart", php: "php", c: "c", h: "c", cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", cs: "csharp",
  sh: "shell", bash: "shell", zsh: "shell", fish: "shell", bat: "bat", cmd: "bat", ps1: "powershell",
  yml: "yaml", yaml: "yaml", toml: "ini", ini: "ini", cfg: "ini", conf: "ini", env: "ini",
  xml: "xml", svg: "xml", sql: "sql", graphql: "graphql", gql: "graphql", proto: "protobuf",
  lua: "lua", r: "r", pl: "perl", ex: "elixir", exs: "elixir", hs: "haskell", clj: "clojure", scala: "scala",
  tf: "hcl", tex: "latex", diff: "diff", patch: "diff", ipynb: "json", txt: "plaintext", log: "plaintext",
  dockerfile: "dockerfile", "": "plaintext",
};

export function monacoLanguage(path: string): string {
  const name = basename(path).toLowerCase();
  if (name === "dockerfile" || name.startsWith("dockerfile")) return "dockerfile";
  if (name === "makefile") return "makefile";
  if (name === "license" || name === "readme") return "plaintext";
  if (name.startsWith(".env")) return "ini";
  const ext = extOf(path);
  return MONACO_LANG[ext] ?? "plaintext";
}

export function mimeFor(path: string): string {
  const ext = extOf(path);
  const map: Record<string, string> = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp",
    ico: "image/x-icon", avif: "image/avif", tiff: "image/tiff", tif: "image/tiff", svg: "image/svg+xml",
    pdf: "application/pdf", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", m4v: "video/x-m4v",
    ogv: "video/ogg", mkv: "video/x-matroska", avi: "video/x-msvideo",
    mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", m4a: "audio/mp4", flac: "audio/flac",
    aac: "audio/aac", opus: "audio/opus", html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript",
    json: "application/json", txt: "text/plain", md: "text/markdown", csv: "text/csv", xml: "application/xml",
  };
  return map[ext] ?? "application/octet-stream";
}

export function splitLines(text: string): string[] {
  return text.split(/\r?\n/);
}

/** Very small CSV parser that handles quoted fields — good enough for previews. */
export function parseCsv(text: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.slice(0, 500);
}

/* ---------------------------------- base64 --------------------------------- */

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s/g, "");
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function utf8ToBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

export function base64ToUtf8(b64: string): string {
  return new TextDecoder().decode(base64ToBytes(b64));
}

export function isProbablyBinary(path: string): boolean {
  const kind = previewKind(path);
  return kind === "image" || kind === "svg" || kind === "pdf" || kind === "video" || kind === "audio" || kind === "binary";
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function shortSha(sha: string | undefined | null): string {
  return sha ? sha.slice(0, 7) : "";
}

export function repoUrl(owner: string, name: string) {
  return `/repo?o=${encodeURIComponent(owner)}&r=${encodeURIComponent(name)}`;
}

export function uid(prefix = "") {
  return `${prefix}${Math.random().toString(36).slice(2, 9)}`;
}
