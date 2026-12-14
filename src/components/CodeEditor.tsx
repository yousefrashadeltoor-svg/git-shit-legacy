"use client";

import { loader } from "@monaco-editor/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { cn, monacoLanguage } from "@/lib/utils";

const MonacoEditor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-faint">Loading editor…</div>
  ),
});

export interface CodeEditorProps {
  value: string;
  path?: string;
  language?: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
  height?: string | number;
  className?: string;
  minimap?: boolean;
  wordWrap?: boolean;
  lineNumbers?: boolean;
  fontSize?: number;
}

/**
 * VS Code-grade editor: Monaco. If the CDN that ships Monaco is unreachable, the component
 * degrades to a fully functional plain-text editor instead of breaking the page.
 */
export function CodeEditor({
  value,
  path,
  language,
  readOnly = false,
  onChange,
  height = "100%",
  className,
  minimap = false,
  wordWrap = true,
  lineNumbers = true,
  fontSize = 13,
}: CodeEditorProps) {
  const theme = useApp((s) => s.settings.theme);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    timer.current = setTimeout(() => {
      if (alive && !ready) setFailed(true);
    }, 20000);
    loader
      .init()
      .then(() => {
        if (!alive) return;
        setReady(true);
        if (timer.current) clearTimeout(timer.current);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lang = language ?? (path ? monacoLanguage(path) : "plaintext");

  if (failed) {
    return (
      <textarea
        dir="ltr"
        spellCheck={false}
        readOnly={readOnly}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        style={{ height, fontSize }}
        className={cn(
          "gs-scroll w-full resize-none bg-transparent p-4 font-mono leading-relaxed text-fg outline-none",
          className,
        )}
      />
    );
  }

  return (
    <div dir="ltr" style={{ height }} className={cn("relative w-full overflow-hidden", className)}>
      <MonacoEditor
        height="100%"
        value={value}
        language={lang}
        theme={theme === "dark" ? "vs-dark" : "light"}
        onChange={(next) => onChange?.(next ?? "")}
        options={{
          readOnly,
          fontSize,
          fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
          fontLigatures: true,
          minimap: { enabled: minimap },
          wordWrap: wordWrap ? "on" : "off",
          lineNumbers: lineNumbers ? "on" : "off",
          scrollBeyondLastLine: false,
          automaticLayout: true,
          smoothScrolling: true,
          cursorBlinking: "smooth",
          renderLineHighlight: "all",
          tabSize: 2,
          insertSpaces: true,
          bracketPairColorization: { enabled: true },
          guides: { bracketPairs: true, indentation: true },
          padding: { top: 14, bottom: 24 },
          scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9, useShadows: false },
          overviewRulerLanes: 0,
          hideCursorInOverviewRuler: true,
          fixedOverflowWidgets: true,
          contextmenu: true,
          roundedSelection: true,
          renderWhitespace: "selection",
          stickyScroll: { enabled: false },
        }}
      />
    </div>
  );
}

export default CodeEditor;
