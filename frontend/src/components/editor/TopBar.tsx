import {
  LoaderCircle,
  Maximize,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from "./model";
import { useEditorStore } from "./store";
import { IconButton, cn } from "./ui";

const LINKS = [
  { href: "/", label: "Home", active: false },
  { href: "/editor", label: "Editor", active: true },
  { href: "/jobs", label: "Jobs", active: false },
];

export function TopBar() {
  const template = useEditorStore((state) => state.template);
  const designName = useEditorStore((state) => state.designName);
  const setDesignName = useEditorStore((state) => state.setDesignName);
  const zoom = useEditorStore((state) => state.zoom);
  const pan = useEditorStore((state) => state.pan);
  const setView = useEditorStore((state) => state.setView);
  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);
  const canUndo = useEditorStore((state) => state.past.length > 0);
  const canRedo = useEditorStore((state) => state.future.length > 0);
  const generating = useEditorStore((state) => state.generating);
  const startBatch = useEditorStore((state) => state.startBatch);
  const notify = useEditorStore((state) => state.notify);
  const elementCount = useEditorStore((state) => state.elements.length);

  const zoomBy = (direction: 1 | -1) => {
    const next = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, Math.round((zoom + direction * ZOOM_STEP) * 100) / 100),
    );
    if (next !== zoom) setView(next, pan);
  };

  // Save and Generate both persist the design as a job and start rendering.
  const handleStart = () => {
    if (!template) {
      notify("Upload a PDF first", "error");
      return;
    }
    if (elementCount === 0) {
      notify("Add at least one element first", "error");
      return;
    }
    void startBatch().then((started) => {
      if (started) window.location.href = "/jobs";
    });
  };

  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#e8e0cf] bg-[#fffefb] px-4">
      <div className="flex min-w-0 items-center gap-5">
        <a
          href="/"
          className="ed-serif shrink-0 text-[22px] font-medium leading-none tracking-[-0.01em] text-[#171f33]"
        >
          Certora
        </a>

        <nav aria-label="Primary" className="flex h-16 items-center gap-5 text-[13px]">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={link.active ? "page" : undefined}
              className={cn(
                "relative flex h-16 items-center font-medium transition-colors",
                link.active
                  ? "text-[#171f33] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[#a88443]"
                  : "text-[#6b7080] hover:text-[#171f33]",
              )}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden min-w-0 items-center gap-2 border-l border-[#e8e0cf] pl-4 xl:flex">
          <label className="sr-only" htmlFor="design-name">
            Design name
          </label>
          <input
            id="design-name"
            value={designName}
            onChange={(event) => setDesignName(event.target.value)}
            spellCheck={false}
            className="w-[168px] rounded-[6px] border border-transparent bg-transparent px-1 py-1 text-[13px] font-medium text-[#171f33] outline-none transition-colors hover:border-[#e8e0cf] focus:border-[#a88443] focus:bg-[#fffefb]"
          />
        </div>
      </div>

      <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-[#e8e0cf] bg-[#fffefb] p-1 shadow-[0_2px_10px_-8px_rgba(23,31,51,0.4)]">
        <IconButton label="Undo (Ctrl/Cmd+Z)" onClick={undo} disabled={!canUndo}>
          <Undo2 className="h-4 w-4" aria-hidden="true" />
        </IconButton>
        <IconButton label="Redo (Shift+Ctrl/Cmd+Z)" onClick={redo} disabled={!canRedo}>
          <Redo2 className="h-4 w-4" aria-hidden="true" />
        </IconButton>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-[#e8e0cf]" />
        <IconButton label="Zoom out" onClick={() => zoomBy(-1)} disabled={zoom <= MIN_ZOOM}>
          <ZoomOut className="h-4 w-4" aria-hidden="true" />
        </IconButton>
        <span className="w-11 text-center text-[12px] font-medium tabular-nums text-[#5b6070]">
          {Math.round(zoom * 100)}%
        </span>
        <IconButton label="Zoom in" onClick={() => zoomBy(1)} disabled={zoom >= MAX_ZOOM}>
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label="Fit page to view"
          onClick={() => useEditorStore.getState().requestFit()}
        >
          <Maximize className="h-4 w-4" aria-hidden="true" />
        </IconButton>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={handleStart}
          disabled={!template || generating}
          className="ed-btn ed-btn-outline"
          title={template ? "Save and start rendering" : "Upload a PDF first"}
        >
          {generating ? (
            <LoaderCircle className="ed-spin h-4 w-4" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          {generating ? "Starting…" : "Save"}
        </button>
        <button
          type="button"
          onClick={handleStart}
          disabled={!template || generating}
          className="ed-btn ed-btn-primary"
          title={template ? "Generate certificates" : "Upload a PDF first"}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Generate
        </button>
      </div>
    </header>
  );
}