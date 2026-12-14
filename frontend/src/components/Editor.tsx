import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { TopBar } from "./editor/TopBar";
import { LeftPanel } from "./editor/LeftPanel";
import { CanvasStage } from "./editor/CanvasStage";
import { Inspector } from "./editor/Inspector";
import { useEditorStore } from "./editor/store";
import { loadEditorDraft, saveEditorDraft } from "./editor/draft";

/**
 * Editor shell: top bar, collapsible insert/data panel, canvas, inspector.
 * Document state lives in the zustand store; this component only wires
 * layout, global shortcuts and transient feedback together.
 */
export default function Editor() {
  const leftOpen = useEditorStore((state) => state.leftOpen);
  const setLeftOpen = useEditorStore((state) => state.setLeftOpen);
  const toast = useEditorStore((state) => state.toast);
  const batchError = useEditorStore((state) => state.batchError);
  const clearBatchError = useEditorStore((state) => state.clearBatchError);

  useEditorShortcuts();

  // Draft persistence: restore on mount, debounce-save every change. Blob
  // preview URLs are stripped; image elements keep their assetId for output.
  const hydrated = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void loadEditorDraft().then((draft) => {
      if (cancelled) return;
      if (draft) useEditorStore.getState().hydrateFromDraft(draft);
      hydrated.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      if (!hydrated.current) return;
      if (
        state.template === previous.template &&
        state.elements === previous.elements &&
        state.data === previous.data &&
        state.designName === previous.designName
      ) {
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void saveEditorDraft({
          template: state.template,
          templateName: state.templateName,
          designName: state.designName,
          elements: state.elements,
          data: state.data,
          savedAt: Date.now(),
        });
      }, 400);
    });
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <div className="editor-root">
      <TopBar />

      {batchError && (
        <div
          role="alert"
          className="flex items-start gap-2 border-b border-[#ecd9d2] bg-[#fdf2ef] px-4 py-2 text-[12.5px] leading-5 text-[#8f3a28]"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">{batchError}</span>
          <button
            type="button"
            onClick={clearBatchError}
            aria-label="Dismiss batch error"
            className="rounded px-1 text-[#8f3a28] hover:bg-[#f6e2dc]"
          >
            ×
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {leftOpen ? (
          <LeftPanel />
        ) : (
          <div className="flex w-11 shrink-0 flex-col items-center border-r border-[#e8e0cf] bg-[#fffefb] py-3">
            <button
              type="button"
              onClick={() => setLeftOpen(true)}
              title="Open insert & layers panel"
              aria-label="Open insert & layers panel"
              className="ed-icon-btn flex h-9 w-9 items-center justify-center rounded-lg"
            >
              <PanelLeftOpenIcon />
            </button>
          </div>
        )}

        <main className="relative min-w-0 flex-1">
          <CanvasStage />
        </main>

        <Inspector />
      </div>

      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
      >
        {toast && (
          <div
            className="ed-toast pointer-events-auto flex items-center gap-2 rounded-lg border px-3.5 py-2 text-[12.5px] font-medium shadow-[0_18px_38px_-20px_rgba(23,31,51,0.55)]"
            style={toastStyles(toast.tone)}
            role={toast.tone === "error" ? "alert" : "status"}
          >
            {toast.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : toast.tone === "error" ? (
              <TriangleAlert className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Info className="h-4 w-4" aria-hidden="true" />
            )}
            {toast.message}
          </div>
        )}
      </div>
    </div>
  );
}

function PanelLeftOpenIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18" />
      <path d="M14 9l3 3-3 3" />
    </svg>
  );
}

function useEditorShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;

      const state = useEditorStore.getState();
      const selected = state.elements.find((element) => element.id === state.selectedId);
      const mod = event.metaKey || event.ctrlKey;

      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }

      if (event.key === "Escape") {
        if (state.selectedId) {
          event.preventDefault();
          state.selectElement(null);
        }
        return;
      }

      if (!selected || selected.locked) return;

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        state.deleteElement(selected.id);
        return;
      }

      const step = event.shiftKey ? 10 : 1;
      let dx = 0;
      let dy = 0;
      switch (event.key) {
        case "ArrowLeft":
          dx = -step;
          break;
        case "ArrowRight":
          dx = step;
          break;
        case "ArrowUp":
          dy = -step;
          break;
        case "ArrowDown":
          dy = step;
          break;
        default:
          return;
      }

      event.preventDefault();
      const template = state.template;
      const maxX = template ? Math.max(0, template.width - selected.width) : Infinity;
      const maxY = template ? Math.max(0, template.height - selected.height) : Infinity;
      state.beginHistory();
      state.updateElement(selected.id, {
        x: Math.round(Math.min(maxX, Math.max(0, selected.x + dx))),
        y: Math.round(Math.min(maxY, Math.max(0, selected.y + dy))),
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  );
}

function toastStyles(tone: "info" | "success" | "error"): CSSProperties {
  if (tone === "success") {
    return { background: "#f3f8ef", borderColor: "#cfe0bd", color: "#3f5d2a" };
  }
  if (tone === "error") {
    return { background: "#fdf2ef", borderColor: "#ecd9d2", color: "#9d3c2b" };
  }
  return { background: "#fffefb", borderColor: "#e8e0cf", color: "#171f33" };
}