"use client";

import { useEffect, useRef } from "react";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { oneDark } from "@codemirror/theme-one-dark";
import { languageExtensionsFor } from "@/lib/langs";
import { cn } from "@/lib/utils";

type CodeEditorProps = {
  value: string;
  path?: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
  onSave?: () => void;
  fontSize?: number;
  tabSize?: number;
  wordWrap?: boolean;
  className?: string;
};

/**
 * CodeMirror 6 wrapped to feel like the VS Code editor: line numbers, folding,
 * bracket matching, autocomplete, multi-cursor, search, command keymap.
 */
export function CodeEditor({
  value,
  path = "file.txt",
  readOnly = false,
  onChange,
  onSave,
  fontSize = 13,
  tabSize = 2,
  wordWrap = false,
  className,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const compartments = useRef({
    lang: new Compartment(),
    appearance: new Compartment(),
    readonly: new Compartment(),
  });

  onChangeRef.current = onChange;
  onSaveRef.current = onSave;

  const appearanceExtensions = (size: number, tab: number, wrap: boolean): Extension[] => [
    EditorView.theme({
      "&": { fontSize: `${size}px`, backgroundColor: "transparent" },
      ".cm-scroller": { fontFamily: "var(--font-mono)" },
    }),
    EditorState.tabSize.of(tab),
    ...(wrap ? [EditorView.lineWrapping] : []),
  ];

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        oneDark,
        compartments.current.lang.of(languageExtensionsFor(path)),
        compartments.current.readonly.of([
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
        ]),
        compartments.current.appearance.of(appearanceExtensions(fontSize, tabSize, wordWrap)),
        keymap.of([
          {
            key: "Mod-s",
            preventDefault: true,
            run: () => {
              onSaveRef.current?.();
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current?.(update.state.doc.toString());
        }),
      ],
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: compartments.current.lang.reconfigure(languageExtensionsFor(path)) });
  }, [path]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: compartments.current.readonly.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: compartments.current.appearance.reconfigure(appearanceExtensions(fontSize, tabSize, wordWrap)),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontSize, tabSize, wordWrap]);

  return <div ref={hostRef} className={cn("cm-shell h-full w-full overflow-hidden", className)} dir="ltr" />;
}
