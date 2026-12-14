"use client";

import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Download, ExternalLink, FileWarning } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getBlobBytes } from "@/lib/github";
import { extractArchive } from "@/lib/archive";
import { baseName, base64ToBytes, bytesToBlob, bytesToText, downloadBlob, errorMessage, formatBytes } from "@/lib/utils";
import { isArchivePath, kindOf, mimeOf, languageLabel, type PreviewKind } from "@/lib/filetypes";
import { FileIcon } from "@/lib/fileicons";
import { CodeEditor } from "./CodeEditor";
import { Button, Spinner } from "./ui";

const MAX_FETCH_BYTES = 16 * 1024 * 1024;
const MAX_TEXT_CHARS = 300_000;
const MAX_BYTES_PREVIEW = 60 * 1024 * 1024;

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function hexDump(bytes: Uint8Array): string[] {
  const lines: string[] = [];
  const limit = Math.min(bytes.length, 256);
  for (let offset = 0; offset < limit; offset += 16) {
    const slice = bytes.subarray(offset, offset + 16);
    const hex = Array.from(slice)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join(" ")
      .padEnd(47, " ");
    const ascii = Array.from(slice)
      .map((byte) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : "."))
      .join("");
    lines.push(`${offset.toString(16).padStart(4, "0")}  ${hex}  ${ascii}`);
  }
  return lines;
}

export type FilePreviewProps = {
  path: string;
  bytes?: Uint8Array | null;
  base64?: string | null;
  token?: string | null;
  owner?: string;
  repo?: string;
  sha?: string;
  size?: number;
  className?: string;
  onDownload?: () => void | Promise<void>;
};

export function FilePreview({
  path,
  bytes,
  base64,
  token,
  owner,
  repo,
  sha,
  size,
  className,
  onDownload,
}: FilePreviewProps) {
  const { t } = useI18n();
  const kind: PreviewKind = kindOf(path);

  const localBytes = useMemo(() => {
    if (bytes) return bytes;
    if (base64) return base64ToBytes(base64);
    return null;
  }, [bytes, base64]);

  const [fetched, setFetched] = useState<Uint8Array | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    if (localBytes) {
      setFetched(null);
      setFetchError(null);
      return;
    }
    if (!token || !owner || !repo || !sha) {
      setFetchError("missing");
      return;
    }
    if (size && size > MAX_FETCH_BYTES) {
      setFetchError("too-large");
      return;
    }
    let cancelled = false;
    setFetching(true);
    setFetchError(null);
    getBlobBytes(token, owner, repo, sha)
      .then((data) => {
        if (!cancelled) setFetched(data);
      })
      .catch((error) => {
        if (!cancelled) setFetchError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [localBytes, token, owner, repo, sha, size]);

  const resolved = localBytes ?? fetched;
  const effectiveSize = resolved?.length ?? size ?? 0;
  const tooBig = effectiveSize > MAX_BYTES_PREVIEW;

  const text = useMemo(() => {
    if (!resolved) return "";
    if (tooBig) return "";
    if (kind === "binary" || kind === "archive" || kind === "office") return "";
    return bytesToText(resolved);
  }, [resolved, kind, tooBig]);

  const needsObjectUrl =
    kind === "image" || kind === "svg" || kind === "video" || kind === "audio" || kind === "pdf" || kind === "font";

  useEffect(() => {
    if (!needsObjectUrl || !resolved || tooBig) {
      setMediaUrl(null);
      return;
    }
    const url = URL.createObjectURL(bytesToBlob(resolved, mimeOf(path)));
    setMediaUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [needsObjectUrl, resolved, path, tooBig]);

  const archiveEntries = useMemo(() => {
    if (kind !== "archive" || !resolved || tooBig || resolved.length > 30 * 1024 * 1024) return null;
    try {
      return extractArchive(path, resolved).slice(0, 400);
    } catch {
      return null;
    }
  }, [kind, resolved, tooBig, path]);

  const download = () => {
    if (onDownload) {
      void onDownload();
      return;
    }
    if (!resolved) return;
    downloadBlob(bytesToBlob(resolved, mimeOf(path)), baseName(path));
  };

  const openRaw = () => {
    if (!resolved) return;
    const url = URL.createObjectURL(bytesToBlob(resolved, mimeOf(path)));
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const unavailable = (reason?: string) => (
    <div className={`flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center ${className ?? ""}`}>
      <FileIcon name={path} size={46} preferKind />
      <div>
        <p className="text-sm font-bold text-white">{t("prev.unavailable")}</p>
        <p className="mt-1 text-[0.78rem] leading-relaxed text-slate-400">
          {reason === "too-large" ? t("repo.tooLarge", { name: baseName(path) }) : t("prev.unavailableDesc")}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" onClick={download} disabled={!resolved && !onDownload}>
          <Download size={14} /> {t("prev.download")}
        </Button>
        {resolved ? (
          <Button size="sm" variant="ghost" onClick={openRaw}>
            <ExternalLink size={14} /> {t("prev.openRaw")}
          </Button>
        ) : null}
      </div>
    </div>
  );

  if (!resolved && fetching) {
    return (
      <div className={`grid place-items-center rounded-2xl border border-white/10 bg-white/[0.02] p-12 ${className ?? ""}`}>
        <div className="flex flex-col items-center gap-3 text-slate-300">
          <Spinner size={22} />
          <span className="text-[0.8rem]">{t("prev.loading")}</span>
        </div>
      </div>
    );
  }

  if (!resolved || tooBig) {
    return unavailable(fetchError ?? (tooBig ? "too-large" : undefined));
  }

  const frame = (children: React.ReactNode) => <div className={className}>{children}</div>;

  switch (kind) {
    case "image":
      return frame(
        <div className="grid place-items-center overflow-hidden rounded-2xl border border-white/10 bg-[repeating-conic-gradient(rgba(255,255,255,0.045)_0%_25%,transparent_0%_50%)] [background-size:22px_22px] p-3">
          {mediaUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl} alt={baseName(path)} className="max-h-[62vh] w-auto max-w-full rounded-xl object-contain shadow-2xl" />
          ) : (
            <Spinner />
          )}
        </div>,
      );

    case "svg":
      return frame(
        <div className="space-y-3">
          <div className="grid place-items-center overflow-hidden rounded-2xl border border-white/10 bg-[repeating-conic-gradient(rgba(255,255,255,0.045)_0%_25%,transparent_0%_50%)] [background-size:22px_22px] p-4">
            {mediaUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl} alt={baseName(path)} className="max-h-[52vh] w-auto max-w-full object-contain" />
            ) : (
              <Spinner />
            )}
          </div>
          <button type="button" className="btn btn-sm" onClick={() => setShowSource((previous) => !previous)}>
            {showSource ? t("prev.image") : t("prev.svgSource")}
          </button>
          {showSource ? (
            <div className="h-[46vh] overflow-hidden rounded-2xl border border-white/10">
              <CodeEditor value={text.slice(0, MAX_TEXT_CHARS)} path="vector.svg" readOnly />
            </div>
          ) : null}
        </div>,
      );

    case "video":
      return frame(
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
          {mediaUrl ? (
            <video src={mediaUrl} controls playsInline className="max-h-[62vh] w-full bg-black" />
          ) : (
            <div className="grid h-40 place-items-center">
              <Spinner />
            </div>
          )}
        </div>,
      );

    case "audio":
      return frame(
        <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-violet-500/10 to-cyan-500/5 p-5">
          <div className="mb-3 flex items-center gap-3">
            <FileIcon name={path} size={30} preferKind />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">{baseName(path)}</p>
              <p className="text-[0.72rem] text-slate-400">
                {languageLabel(path)} · {formatBytes(resolved.length)}
              </p>
            </div>
          </div>
          {mediaUrl ? <audio src={mediaUrl} controls className="w-full" preload="metadata" /> : <Spinner />}
        </div>,
      );

    case "pdf":
      return frame(
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
          {mediaUrl ? (
            <iframe src={mediaUrl} title={baseName(path)} className="h-[68vh] w-full" />
          ) : (
            <div className="grid h-40 place-items-center">
              <Spinner />
            </div>
          )}
        </div>,
      );

    case "markdown":
      return frame(
        <article className="git-md max-h-[70vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#060910]/70 p-5" dir="auto">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ href, children }) => (
                <a href={href} target="_blank" rel="noreferrer noopener">
                  {children}
                </a>
              ),
            }}
          >
            {text.slice(0, MAX_TEXT_CHARS)}
          </ReactMarkdown>
        </article>,
      );

    case "html":
      return frame(
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white">
          <iframe
            srcDoc={text.slice(0, MAX_TEXT_CHARS)}
            title={baseName(path)}
            className="h-[68vh] w-full bg-white"
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
          />
          <p className="border-t border-black/10 bg-[#f5f6fb] px-3 py-2 text-[0.7rem] text-slate-500">
            {t("prev.html")} · {baseName(path)}
          </p>
        </div>,
      );

    case "json": {
      let pretty = text;
      let invalid = false;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        invalid = true;
      }
      return frame(
        <div className="space-y-2">
          {invalid ? <p className="text-[0.78rem] font-semibold text-rose-300">{t("prev.invalidJson")}</p> : null}
          <div className="h-[62vh] overflow-hidden rounded-2xl border border-white/10 bg-[#060910]/70">
            <CodeEditor value={pretty.slice(0, MAX_TEXT_CHARS)} path={`preview-${baseName(path)}`} readOnly />
          </div>
        </div>,
      );
    }

    case "csv": {
      const rows = parseDelimited(text, path.toLowerCase().endsWith(".tsv") ? "\t" : ",").slice(0, 300);
      const header = rows[0] ?? [];
      const body = rows.slice(1);
      return frame(
        <div className="space-y-2">
          <p className="text-[0.75rem] text-slate-400">{t("prev.rows", { n: rows.length - 1 })}</p>
          <div className="max-h-[62vh] overflow-auto rounded-2xl border border-white/10">
            <table className="w-full border-collapse text-[0.78rem]">
              <thead className="sticky top-0 bg-[#0c1120] text-slate-200">
                <tr>
                  {header.map((cell, index) => (
                    <th key={index} className="whitespace-nowrap border-b border-white/10 px-3 py-2 text-start font-bold">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((row, rowIndex) => (
                  <tr key={rowIndex} className="odd:bg-white/[0.02]">
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="max-w-[320px] truncate border-b border-white/5 px-3 py-1.5 text-slate-300">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>,
      );
    }

    case "archive":
      return frame(
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <div className="mb-3 flex items-center gap-3">
            <FileIcon name={path} size={34} preferKind />
            <div>
              <p className="text-sm font-bold text-white">{baseName(path)}</p>
              <p className="text-[0.72rem] text-slate-400">
                {languageLabel(path)} · {formatBytes(resolved.length)}
              </p>
            </div>
          </div>
          {archiveEntries ? (
            <div className="max-h-[52vh] overflow-auto rounded-xl border border-white/10 bg-[#060910]/70 p-2 font-mono text-[0.75rem]" dir="ltr">
              {archiveEntries.length === 0 ? (
                <p className="p-3 text-slate-400">{t("repo.emptyFolder")}</p>
              ) : (
                archiveEntries.map((entry) => (
                  <div key={entry.path} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1 hover:bg-white/[0.04]">
                    <span className="flex min-w-0 items-center gap-2">
                      <FileIcon name={entry.path} size={14} />
                      <span className="truncate text-slate-300">{entry.path}</span>
                    </span>
                    <span className="shrink-0 text-slate-500">{formatBytes(entry.data.length)}</span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <p className="text-[0.8rem] text-slate-400">{t("prev.unavailableDesc")}</p>
          )}
          {isArchivePath(path) ? (
            <p className="mt-3 text-[0.72rem] text-slate-500">{t("repo.archiveOnly")}</p>
          ) : null}
        </div>,
      );

    case "font":
      return frame(
        <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <div className="flex items-center gap-3">
            <FileIcon name={path} size={30} preferKind />
            <div>
              <p className="text-sm font-bold text-white">{baseName(path)}</p>
              <p className="text-[0.72rem] text-slate-400">{formatBytes(resolved.length)}</p>
            </div>
          </div>
          {mediaUrl ? (
            <>
              <style>{`@font-face { font-family: "GSFontPreview"; src: url("${mediaUrl}"); }`}</style>
              <p className="gs-font text-3xl leading-snug text-white" style={{ fontFamily: '"GSFontPreview", sans-serif' }}>
                The quick brown fox jumps over the lazy dog — 0123456789
              </p>
              <p className="text-xl text-slate-300" style={{ fontFamily: '"GSFontPreview", sans-serif' }}>
                أبجد هوز حطي كلمن سعفص قرشت ثخذ ضظغ
              </p>
            </>
          ) : null}
        </div>,
      );

    case "code":
    case "text":
      return frame(
        <div className="space-y-2">
          {text.length > MAX_TEXT_CHARS ? (
            <p className="text-[0.75rem] text-amber-300">{t("prev.truncated", { n: `${Math.round(MAX_TEXT_CHARS / 1000)}K` })}</p>
          ) : null}
          <div className="h-[62vh] overflow-hidden rounded-2xl border border-white/10 bg-[#060910]/70">
            <CodeEditor value={text.slice(0, MAX_TEXT_CHARS)} path={path} readOnly />
          </div>
        </div>,
      );

    case "binary":
      return frame(
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <FileIcon name={path} size={34} preferKind />
            <div>
              <p className="text-sm font-bold text-white">{baseName(path)}</p>
              <p className="text-[0.72rem] text-slate-400">
                {t("prev.binary")} · {formatBytes(resolved.length)}
              </p>
            </div>
          </div>
          <pre className="max-h-[42vh] overflow-auto rounded-2xl border border-white/10 bg-[#060910]/80 p-4 font-mono text-[0.74rem] leading-relaxed text-slate-300" dir="ltr">
            {hexDump(resolved).join("\n")}
          </pre>
        </div>,
      );

    case "office":
    default:
      return unavailable();
  }
}

export function PreviewFallbackIcon() {
  return <FileWarning size={16} />;
}
