import { extOf } from "./utils";

export type PreviewKind =
  | "image"
  | "svg"
  | "video"
  | "audio"
  | "pdf"
  | "markdown"
  | "html"
  | "json"
  | "csv"
  | "code"
  | "text"
  | "archive"
  | "font"
  | "office"
  | "binary";

export const KIND_BY_EXT: Record<string, PreviewKind> = {
  // images
  png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image", avif: "image", bmp: "image",
  ico: "image", tif: "image", tiff: "image",
  svg: "svg",
  // media
  mp4: "video", m4v: "video", webm: "video", mov: "video", ogv: "video", mkv: "video", avi: "video",
  mp3: "audio", wav: "audio", ogg: "audio", oga: "audio", flac: "audio", m4a: "audio", aac: "audio", opus: "audio",
  // documents
  pdf: "pdf",
  md: "markdown", mdx: "markdown", markdown: "markdown",
  html: "html", htm: "html", xhtml: "html",
  json: "json", jsonc: "json", json5: "json", geojson: "json", webmanifest: "json", map: "json", ipynb: "json",
  csv: "csv", tsv: "csv",
  // archives
  zip: "archive", tar: "archive", gz: "archive", tgz: "archive", bz2: "archive", xz: "archive",
  rar: "archive", "7z": "archive", jar: "archive",
  // fonts
  woff: "font", woff2: "font", ttf: "font", otf: "font", eot: "font",
  // office
  doc: "office", docx: "office", xls: "office", xlsx: "office", ppt: "office", pptx: "office",
  odt: "office", ods: "office", odp: "office", rtf: "office", epub: "office",
  // binaries
  exe: "binary", dll: "binary", so: "binary", dylib: "binary", bin: "binary", wasm: "binary",
  class: "binary", pyc: "binary", o: "binary", a: "binary", lib: "binary", db: "binary",
  sqlite: "binary", iso: "binary", dmg: "binary", apk: "binary", ipa: "binary", msi: "binary",
  psd: "binary", ai: "binary", sketch: "binary", fig: "binary", blend: "binary", obj: "binary",
  fb: "binary", stl: "binary", glb: "binary", gltf: "text", pickl: "binary",
  // code
  js: "code", mjs: "code", cjs: "code", jsx: "code", ts: "code", tsx: "code", mts: "code", cts: "code",
  css: "code", scss: "code", sass: "code", less: "code", styl: "code",
  py: "code", pyi: "code", rb: "code", go: "code", rs: "code", java: "code", kt: "code", kts: "code",
  scala: "code", groovy: "code", gradle: "code", c: "code", h: "code", cpp: "code", cc: "code", hpp: "code",
  cxx: "code", cs: "code", php: "code", swift: "code", m: "code", mm: "code", dart: "code", lua: "code",
  r: "code", jl: "code", ex: "code", exs: "code", erl: "code", hs: "code", clj: "code", cljs: "code",
  zig: "code", nim: "code", sol: "code", pl: "code", pm: "code", tcl: "code", v: "code", vhd: "code",
  sv: "code", vhdl: "code", asm: "code", s: "code",
  sh: "code", bash: "code", zsh: "code", fish: "code", ps1: "code", bat: "code", cmd: "code",
  vue: "code", svelte: "code", astro: "code", liquid: "code",
  xml: "code", xsl: "code", xslt: "code", plist: "code", resx: "code", csproj: "code",
  yml: "code", yaml: "code", toml: "code", ini: "code", cfg: "code", conf: "code", properties: "code",
  env: "code", editorconfig: "code", gitignore: "code", gitattributes: "code", dockerignore: "code",
  dockerfile: "code", makefile: "code", mk: "code", cmake: "code", bazel: "code", tf: "code", tfvars: "code",
  hcl: "code", sql: "code", graphql: "code", gql: "code", proto: "code", prisma: "code", tex: "code",
  bib: "code", nix: "code", http: "code", lock: "code", coffee: "code", hbs: "code", ejs: "code",
  pug: "code", twig: "code", jenkinsfile: "code", license: "text", txt: "text", log: "text",
};

export function kindOf(path: string): PreviewKind {
  return KIND_BY_EXT[extOf(path)] ?? "text";
}

export function isArchivePath(path: string): boolean {
  const ext = extOf(path);
  return ["zip", "tar", "gz", "tgz", "bz2", "xz", "rar", "7z"].includes(ext);
}

export const MIME_BY_EXT: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  avif: "image/avif", bmp: "image/bmp", ico: "image/x-icon", tif: "image/tiff", tiff: "image/tiff",
  svg: "image/svg+xml",
  mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogv: "video/ogg", mov: "video/quicktime",
  mkv: "video/x-matroska", avi: "video/x-msvideo",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", flac: "audio/flac",
  m4a: "audio/mp4", aac: "audio/aac", opus: "audio/opus",
  pdf: "application/pdf",
  html: "text/html", htm: "text/html", xhtml: "application/xhtml+xml",
  json: "application/json", jsonc: "application/json", geojson: "application/geo+json",
  csv: "text/csv", tsv: "text/tab-separated-values",
  md: "text/markdown", mdx: "text/markdown",
  xml: "application/xml", yml: "application/yaml", yaml: "application/yaml",
  zip: "application/zip", gz: "application/gzip", tar: "application/x-tar",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf",
  txt: "text/plain", log: "text/plain",
};

export function mimeOf(path: string): string {
  const ext = extOf(path);
  return MIME_BY_EXT[ext] ?? (kindOf(path) === "code" || kindOf(path) === "text" ? "text/plain;charset=utf-8" : "application/octet-stream");
}

export const LANGUAGE_LABEL: Record<string, string> = {
  js: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", jsx: "JavaScript (JSX)",
  ts: "TypeScript", tsx: "TypeScript (TSX)", mts: "TypeScript", cts: "TypeScript",
  json: "JSON", jsonc: "JSON with Comments", html: "HTML", htm: "HTML", xhtml: "XHTML",
  css: "CSS", scss: "SCSS", sass: "Sass", less: "Less", styl: "Stylus",
  md: "Markdown", mdx: "MDX", py: "Python", pyi: "Python", rb: "Ruby", go: "Go", rs: "Rust",
  java: "Java", kt: "Kotlin", kts: "Kotlin", scala: "Scala", groovy: "Groovy", gradle: "Gradle",
  c: "C", h: "C header", cpp: "C++", cc: "C++", hpp: "C++ header", cxx: "C++", cs: "C#",
  php: "PHP", swift: "Swift", m: "Objective-C", mm: "Objective-C++", dart: "Dart", lua: "Lua",
  r: "R", jl: "Julia", ex: "Elixir", exs: "Elixir", erl: "Erlang", hs: "Haskell", clj: "Clojure",
  zig: "Zig", nim: "Nim", sol: "Solidity", pl: "Perl", tcl: "Tcl", v: "V", asm: "Assembly",
  sh: "Shell", bash: "Bash", zsh: "Zsh", fish: "Fish", ps1: "PowerShell", bat: "Batch", cmd: "Batch",
  vue: "Vue", svelte: "Svelte", astro: "Astro", liquid: "Liquid", xml: "XML", plist: "Property List",
  yml: "YAML", yaml: "YAML", toml: "TOML", ini: "INI", cfg: "Config", conf: "Config",
  env: "Environment", gitignore: "Git Ignore", gitattributes: "Git Attributes",
  dockerfile: "Dockerfile", makefile: "Makefile", cmake: "CMake", tf: "Terraform", hcl: "HCL",
  sql: "SQL", graphql: "GraphQL", gql: "GraphQL", proto: "Protocol Buffers", prisma: "Prisma",
  tex: "LaTeX", nix: "Nix", lock: "Lockfile", coffee: "CoffeeScript", hbs: "Handlebars",
  ejs: "EJS", pug: "Pug", ipynb: "Jupyter Notebook", svg: "SVG", pdf: "PDF", png: "PNG", jpg: "JPEG",
  jpeg: "JPEG", gif: "GIF", webp: "WebP", zip: "ZIP", txt: "Plain Text", license: "License",
};

export function languageLabel(path: string): string {
  return LANGUAGE_LABEL[extOf(path)] ?? "Plain Text";
}

export const GITIGNORE_TEMPLATES_FALLBACK = [
  "Node", "Python", "Java", "Go", "Rust", "C", "C++", "CSharp", "Ruby", "PHP", "Swift", "Dart",
  "Unity", "VisualStudio", "Xcode", "JetBrains", "macOS", "Windows", "Linux", "composer", "Laravel",
  "React", "Next", "Vue", "Angular", "Svelte", "Terraform", "Flutter", "Rails", "Android", "Django",
];

export const LICENSE_FALLBACK = [
  { key: "mit", name: "MIT License" },
  { key: "apache-2.0", name: "Apache License 2.0" },
  { key: "gpl-3.0", name: "GNU General Public License v3.0" },
  { key: "agpl-3.0", name: "GNU Affero General Public License v3.0" },
  { key: "unlicense", name: "The Unlicense" },
  { key: "bsd-3-clause", name: "BSD 3-Clause License" },
  { key: "mpl-2.0", name: "Mozilla Public License 2.0" },
  { key: "lgpl-3.0", name: "GNU Lesser General Public License v3.0" },
  { key: "bsd-2-clause", name: "BSD 2-Clause License" },
  { key: "epl-2.0", name: "Eclipse Public License 2.0" },
];
