"use client";

import { Download } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  base64ToBytes,
  base64ToUtf8,
  basename,
  bytesToBase64,
  extOf,
  formatBytes,
  mimeFor,
  parseCsv,
  previewKind,
} from "@/lib/utils";
import { downloadBytes } from "@/lib/workspace";
import { CodeEditor } from "./CodeEditor";
import { FileIcon } from "./FileIcon";
import { Markdown } from "./Markdown";
import { Button, Segmented } from "./ui";

function useObjectUrl(bytes: Uint8Array | null, mime: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bytes) {
      setUrl(null);
      return;
    }
    const blob = new Blob([new Uint8Array(bytes)], { type: mime });
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [bytes, mime]);
  return url;
}

const MAX_TEXT_PREVIEW = 3 * 1024 * 1024;

export function FilePreview({
  path,
  base64,
  size,
  height = "64vh",
}: {
  path: string;
  base64: string;
  size?: number;
  height?: string;
}) {
  const { t, lang } = useI18n();
  const kind = previewKind(path);
  const [svgView, setSvgView] = useState<"preview" | "code">("preview");
  const [htmlView, setHtmlView] = useState<"preview" | "code">("preview");

  const bytes = useMemo(() => base64ToBytes(base64), [base64]);
  const actualSize = size ?? bytes.byteLength;
  const tooBigForText = actualSize > MAX_TEXT_PREVIEW && ["code", "text", "markdown", "csv", "html", "svg"].includes(kind);
  const text = useMemo(() => {
    if (["code", "text", "markdown", "csv", "html", "svg"].includes(kind) && !tooBigForText) {
      try {
        return base64ToUtf8(base64);
      } catch {
        return "";
      }
    }
    return "";
  }, [base64, kind, tooBigForText]);

  const mime = mimeFor(path);
  const mediaBytes = useMemo(
    () => (["image", "video", "audio", "pdf"].includes(kind) || (kind === "svg" && svgView === "preview") ? bytes : null),
    [bytes, kind, svgView],
  );
  const mediaUrl = useObjectUrl(mediaBytes, kind === "svg" ? "image/svg+xml" : mime);

  const download = () => downloadBytes(bytes, basename(path), mime);

  if (tooBigForText) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-line bg-elev/40 px-6 py-14 text-center">
        <FileIcon path={path} size={40} />
        <p className="text-sm font-medium text-fg">{basename(path)}</p>
        <p className="text-xs text-muted">{formatBytes(actualSize)}</p>
        <p className="max-w-sm text-xs text-muted">{t("common.noPreview")}</p>
        <Button size="sm" onClick={download}>
          <Download className="size-3.5" />
          {t("common.download")}
        </Button>
      </div>
    );
  }

  if (kind === "image") {
    return (
      <div className="flex min-h-40 items-center justify-center overflow-auto rounded-xl border border-line bg-[repeating-conic-gradient(var(--gs-elev)_0%_25%,transparent_0%_50%)] bg-[length:20px_20px] p-4">
        {mediaUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl} alt={basename(path)} className="max-h-[70vh] max-w-full rounded-lg object-contain shadow-lg" />
        ) : null}
      </div>
    );
  }

  if (kind === "svg") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Segmented
            value={svgView}
            onChange={setSvgView}
            options={[
              { value: "preview", label: t("common.preview") },
              { value: "code", label: t("common.code") },
            ]}
          />
          <Button size="sm" variant="secondary" onClick={download}>
            <Download className="size-3.5" />
            {t("common.download")}
          </Button>
        </div>
        {svgView === "preview" ? (
          <div className="flex min-h-40 items-center justify-center overflow-auto rounded-xl border border-line bg-[repeating-conic-gradient(var(--gs-elev)_0%_25%,transparent_0%_50%)] bg-[length:20px_20px] p-4">
            {mediaUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl} alt={basename(path)} className="max-h-[60vh] max-w-full object-contain" />
            ) : null}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line" style={{ height }}>
            <CodeEditor value={text} path={path} readOnly />
          </div>
        )}
      </div>
    );
  }

  if (kind === "pdf") {
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-elev" style={{ height }}>
        {mediaUrl ? <iframe src={mediaUrl} title={basename(path)} className="size-full" /> : null}
      </div>
    );
  }

  if (kind === "video") {
    return (
      <div className="flex items-center justify-center overflow-hidden rounded-xl border border-line bg-black p-2">
        {mediaUrl ? <video src={mediaUrl} controls className="max-h-[70vh] w-full rounded-lg" /> : null}
      </div>
    );
  }

  if (kind === "audio") {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-elev/40 px-6 py-10">
        <FileIcon path={path} size={44} />
        <p className="text-sm font-medium text-fg">{basename(path)}</p>
        {mediaUrl ? <audio src={mediaUrl} controls className="w-full max-w-md" /> : null}
      </div>
    );
  }

  if (kind === "markdown") {
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-surface" style={{ height }}>
        <div className="gs-scroll h-full overflow-y-auto px-5 py-5 sm:px-8">
          <Markdown>{text}</Markdown>
        </div>
      </div>
    );
  }

  if (kind === "html") {
    return (
      <div className="space-y-3">
        <Segmented
          value={htmlView}
          onChange={setHtmlView}
          options={[
            { value: "preview", label: t("common.preview") },
            { value: "code", label: t("common.code") },
          ]}
        />
        {htmlView === "preview" ? (
          <div className="overflow-hidden rounded-xl border border-line bg-white" style={{ height }}>
            <iframe title={basename(path)} srcDoc={text} sandbox="allow-scripts allow-forms allow-popups" className="size-full" />
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line" style={{ height }}>
            <CodeEditor value={text} path={path} readOnly />
          </div>
        )}
      </div>
    );
  }

  if (kind === "csv") {
    const delimiter = extOf(path) === "tsv" ? "\t" : ",";
    const rows = parseCsv(text, delimiter);
    const header = rows[0] ?? [];
    const body = rows.slice(1, 300);
    return (
      <div className="space-y-3">
        <div className="gs-scroll overflow-auto rounded-xl border border-line" style={{ maxHeight: height }}>
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-elev">
              <tr>
                {header.map((cell, i) => (
                  <th key={i} className="whitespace-nowrap border-b border-line px-3 py-2 text-start font-semibold text-fg">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, ri) => (
                <tr key={ri} className="odd:bg-elev/30">
                  {row.map((cell, ci) => (
                    <td key={ci} className="whitespace-nowrap border-b border-line px-3 py-1.5 text-muted">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-faint">
          {rows.length} {t("common.lines")} · {base64ToBytes(base64).byteLength} B
        </p>
      </div>
    );
  }

  if (kind === "code" || kind === "text") {
    return (
      <div className="overflow-hidden rounded-xl border border-line" style={{ height }}>
        <CodeEditor value={text} path={path} readOnly />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line bg-elev/30 px-6 py-14 text-center">
      <FileIcon path={path} size={44} />
      <p className="text-sm font-medium text-fg">{basename(path)}</p>
      <p className="text-xs text-muted">
        {formatBytes(actualSize)} · {mime}
      </p>
      <p className="max-w-sm text-xs text-muted">{t("common.noPreview")}</p>
      <Button size="sm" onClick={download}>
        <Download className="size-3.5" />
        {t("common.download")}
      </Button>
      <span className="sr-only">{lang}</span>
    </div>
  );
}

export function base64FromText(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

export default FilePreview;
