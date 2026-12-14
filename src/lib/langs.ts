import type { Extension } from "@codemirror/state";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { python } from "@codemirror/lang-python";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { extOf } from "./utils";

/** CodeMirror language support by file extension — used by both editors. */
export function languageExtensionsFor(path: string): Extension[] {
  const ext = extOf(path);
  switch (ext) {
    case "js":
    case "mjs":
    case "cjs":
      return [javascript()];
    case "jsx":
      return [javascript({ jsx: true })];
    case "ts":
    case "mts":
    case "cts":
      return [javascript({ typescript: true })];
    case "tsx":
      return [javascript({ jsx: true, typescript: true })];
    case "json":
    case "jsonc":
    case "json5":
    case "geojson":
    case "map":
    case "webmanifest":
    case "ipynb":
      return [json()];
    case "md":
    case "mdx":
    case "markdown":
      return [markdown()];
    case "html":
    case "htm":
    case "xhtml":
    case "vue":
    case "svelte":
    case "astro":
    case "php":
      return [html()];
    case "css":
    case "scss":
    case "sass":
    case "less":
    case "styl":
      return [css()];
    case "py":
    case "pyi":
      return [python()];
    case "c":
    case "h":
    case "cpp":
    case "cc":
    case "hpp":
    case "cxx":
    case "cs":
    case "m":
    case "mm":
    case "objc":
      return [cpp()];
    case "java":
    case "kt":
    case "kts":
    case "scala":
    case "groovy":
    case "gradle":
      return [java()];
    default:
      return [];
  }
}
