import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Hash,
  Image as ImageIcon,
  Lock,
  LockOpen,
  PanelLeftClose,
  QrCode,
  Trash,
  Type,
  Upload,
} from "lucide-react";
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import type { ElementType } from "@certora/shared";
import {
  ELEMENT_DRAG_TYPE,
  LAYER_DRAG_TYPE,
  type EditorElement,
  typeLabel,
} from "./model";
import { useEditorStore } from "./store";
import { IconButton, SectionHeading, cn } from "./ui";

const ELEMENT_TILES: Array<{
  type: ElementType;
  label: string;
  hint: string;
  icon: typeof Type;
}> = [
  { type: "text", label: "Text", hint: "Name, date, course", icon: Type },
  { type: "image", label: "Image", hint: "Photo or signature", icon: ImageIcon },
  { type: "certId", label: "Certificate ID", hint: "Unique identifier", icon: Hash },
  { type: "qr", label: "QR Code", hint: "Verification link", icon: QrCode },
];

const TYPE_ICON: Record<ElementType, typeof Type> = {
  text: Type,
  image: ImageIcon,
  certId: Hash,
  qr: QrCode,
};

export function LeftPanel() {
  const activeTab = useEditorStore((state) => state.activeTab);
  const setActiveTab = useEditorStore((state) => state.setActiveTab);
  const setLeftOpen = useEditorStore((state) => state.setLeftOpen);

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-r border-[#e8e0cf] bg-[#fffefb]">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#e8e0cf] px-3">
        <div role="tablist" aria-label="Editor panel" className="flex h-12 items-center gap-5 px-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "insert"}
            onClick={() => setActiveTab("insert")}
            className={cn("ed-tab", activeTab === "insert" && "is-active")}
          >
            Insert
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "data"}
            onClick={() => setActiveTab("data")}
            className={cn("ed-tab", activeTab === "data" && "is-active")}
          >
            Data
          </button>
        </div>
        <IconButton label="Collapse panel" onClick={() => setLeftOpen(false)}>
          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
        </IconButton>
      </div>

      <div className="ed-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="p-4">
          {activeTab === "insert" ? <InsertTab /> : <DataTab />}
        </div>
        <LayersPanel />
      </div>
    </aside>
  );
}

function InsertTab() {
  const template = useEditorStore((state) => state.template);
  const addElement = useEditorStore((state) => state.addElement);

  return (
    <div className="space-y-5">
      <TemplateCard />

      <section>
        <div className="mb-2 flex items-center justify-between">
          <SectionHeading>Elements</SectionHeading>
          <span className="text-[10px] text-[#9a978d]">Click or drag</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {ELEMENT_TILES.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.type}
                type="button"
                draggable={Boolean(template)}
                disabled={!template}
                title={template ? `Add ${tile.label}` : "Upload a PDF first"}
                onClick={() => addElement(tile.type)}
                onDragStart={(event) => {
                  if (!template) {
                    event.preventDefault();
                    return;
                  }
                  event.dataTransfer.setData(ELEMENT_DRAG_TYPE, tile.type);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                className={cn(
                  "flex flex-col items-start gap-2 rounded-lg border border-[#e8e0cf] bg-[#fffefb] p-3 text-left transition-colors",
                  template
                    ? "cursor-grab hover:border-[#d8c59e] hover:bg-[#faf6ed] active:cursor-grabbing"
                    : "cursor-not-allowed",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-[6px] border",
                    template
                      ? "border-[#e3d8c2] bg-[#f7f1e4] text-[#8a6a2f]"
                      : "border-[#ece5d6] bg-[#f7f3ea] text-[#a5a29a]",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span
                    className={cn(
                      "block text-[13px] font-medium leading-tight",
                      template ? "text-[#171f33]" : "text-[#8b8f9a]",
                    )}
                  >
                    {tile.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-tight text-[#8b8f9a]">
                    {tile.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {!template && (
          <p className="mt-2 text-[11px] text-[#8b8f9a]">Upload a PDF first</p>
        )}
      </section>
    </div>
  );
}

function TemplateCard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const template = useEditorStore((state) => state.template);
  const templateName = useEditorStore((state) => state.templateName);
  const uploading = useEditorStore((state) => state.uploadingTemplate);
  const error = useEditorStore((state) => state.templateError);
  const uploadTemplate = useEditorStore((state) => state.uploadTemplate);

  return (
    <section>
      <SectionHeading>Template</SectionHeading>
      <input
        ref={inputRef}
        type="file"
        aria-label="Template PDF file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void uploadTemplate(file);
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className={cn(
          "mt-2 flex w-full items-center gap-3 rounded-lg border bg-[#fffefb] p-3 text-left transition-colors",
          template
            ? "border-[#e8e0cf] hover:border-[#d8c59e] hover:bg-[#faf6ed]"
            : "border-dashed border-[#d8c59e] hover:border-[#a88443] hover:bg-[#fffbf2]",
          uploading && "cursor-wait",
        )}
      >
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border",
            template
              ? "border-[#e3d8c2] bg-[#f7f1e4] text-[#8a6a2f]"
              : "border-[#e8e0cf] bg-[#faf6ed] text-[#8b8f9a]",
          )}
        >
          {template ? (
            <FileText className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Upload className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-[#171f33]">
            {uploading
              ? "Uploading…"
              : template
                ? (templateName ?? "Template.pdf")
                : "Upload PDF template"}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-[#8b8f9a]">
            {template
              ? `${Math.round(template.width)} × ${Math.round(template.height)} pt · Click to replace`
              : "PDF, max 2 MB"}
          </span>
        </span>
      </button>
      {error && (
        <p role="alert" className="mt-2 rounded-[6px] bg-[#fdf2ef] px-2.5 py-1.5 text-[11px] text-[#9d3c2b]">
          {error}
        </p>
      )}
    </section>
  );
}

function DataTab() {
  const inputRef = useRef<HTMLInputElement>(null);
  const data = useEditorStore((state) => state.data);
  const uploading = useEditorStore((state) => state.uploadingData);
  const error = useEditorStore((state) => state.dataError);
  const uploadData = useEditorStore((state) => state.uploadData);
  const setPreviewRow = useEditorStore((state) => state.setPreviewRow);

  const rowNumber = data.rows.length === 0 ? 0 : data.rowIndex + 1;
  const preview = data.rows[data.rowIndex] ?? {};
  const previewColumns = data.columns.slice(0, 4);

  return (
    <div className="space-y-5">
      <section>
        <SectionHeading>Spreadsheet</SectionHeading>
        <input
          ref={inputRef}
          type="file"
          aria-label="Certificate data file (CSV or Excel)"
          accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void uploadData(file);
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className={cn(
            "mt-2 flex w-full items-center gap-3 rounded-lg border border-dashed border-[#d8c59e] bg-[#fffefb] p-3 text-left transition-colors hover:border-[#a88443] hover:bg-[#fffbf2]",
            uploading && "cursor-wait",
          )}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#e8e0cf] bg-[#faf6ed] text-[#8b8f9a]">
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium text-[#171f33]">
              {uploading
                ? "Reading…"
                : (data.fileName ?? "Upload CSV or Excel")}
            </span>
            <span className="mt-0.5 block text-[11px] text-[#8b8f9a]">
              {data.rows.length > 0
                ? `${data.rows.length.toLocaleString()} rows · ${data.columns.length} columns`
                : "CSV or XLSX, first sheet"}
            </span>
          </span>
        </button>
        {error && (
          <p role="alert" className="mt-2 rounded-[6px] bg-[#fdf2ef] px-2.5 py-1.5 text-[11px] text-[#9d3c2b]">
            {error}
          </p>
        )}
      </section>

      {data.columns.length > 0 ? (
        <>
          <section>
            <div className="mb-2 flex items-center justify-between">
              <SectionHeading>Columns</SectionHeading>
              <span className="text-[10px] text-[#9a978d]">{data.columns.length}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.columns.map((column) => (
                <span
                  key={column}
                  className="ed-chip max-w-[126px] truncate"
                  title={column}
                >
                  {column}
                </span>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <SectionHeading>Preview row</SectionHeading>
              <span className="text-[10px] tabular-nums text-[#8b8f9a]">
                {rowNumber.toLocaleString()} / {data.rows.length.toLocaleString()}
              </span>
            </div>
            <div className="rounded-lg border border-[#e8e0cf] bg-[#fffefb]">
              <div className="flex items-center justify-between border-b border-[#ece5d6] px-2 py-1.5">
                <span className="text-[11px] font-medium text-[#5b6070]">
                  Row {rowNumber.toLocaleString()}
                </span>
                <div className="flex items-center gap-0.5">
                  <IconButton
                    label="Previous row"
                    onClick={() => setPreviewRow(data.rowIndex - 1)}
                    disabled={data.rowIndex <= 0}
                    className="h-7 w-7"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label="Next row"
                    onClick={() => setPreviewRow(data.rowIndex + 1)}
                    disabled={data.rowIndex >= data.rows.length - 1}
                    className="h-7 w-7"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                </div>
              </div>
              <dl className="divide-y divide-[#f0e9db] px-2.5">
                {previewColumns.map((column) => (
                  <div key={column} className="flex gap-2 py-1.5">
                    <dt className="w-[74px] shrink-0 truncate text-[11px] text-[#8b8f9a]" title={column}>
                      {column}
                    </dt>
                    <dd className="min-w-0 flex-1 truncate text-[11px] text-[#171f33]" title={preview[column] ?? ""}>
                      {preview[column] || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            {data.columns.length > previewColumns.length && (
              <p className="mt-1.5 text-[10px] text-[#9a978d]">
                +{data.columns.length - previewColumns.length} more columns
              </p>
            )}
          </section>
        </>
      ) : (
        <p className="text-[11px] leading-5 text-[#8b8f9a]">
          Upload a spreadsheet to map columns to elements. Your first row shows on
          the canvas.
        </p>
      )}
    </div>
  );
}

function LayersPanel() {
  const elements = useEditorStore((state) => state.elements);
  const selectedId = useEditorStore((state) => state.selectedId);
  const selectElement = useEditorStore((state) => state.selectElement);
  const reorderElement = useEditorStore((state) => state.reorderElement);
  const [overDisplayIndex, setOverDisplayIndex] = useState<number | null>(null);

  const displayElements = [...elements].reverse();

  return (
    <section className="border-t border-[#e8e0cf] p-4">
      <div className="mb-2 flex items-center justify-between">
        <SectionHeading>Layers</SectionHeading>
        <span className="text-[10px] tabular-nums text-[#9a978d]">{elements.length}</span>
      </div>

      {displayElements.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[#e8e0cf] px-3 py-4 text-center text-[11px] leading-4 text-[#9a978d]">
          No layers yet. Add an element to get started.
        </p>
      ) : (
        <ul className="space-y-1">
          {displayElements.map((element, displayIndex) => {
            const arrayIndex = elements.length - 1 - displayIndex;
            return (
              <li
                key={element.id}
                onDragOver={(event) => {
                  if (event.dataTransfer.types.includes(LAYER_DRAG_TYPE)) {
                    event.preventDefault();
                    setOverDisplayIndex(displayIndex);
                  }
                }}
                onDragLeave={() => setOverDisplayIndex(null)}
                onDrop={(event) => {
                  const id = event.dataTransfer.getData(LAYER_DRAG_TYPE);
                  setOverDisplayIndex(null);
                  if (!id) return;
                  event.preventDefault();
                  reorderElement(id, arrayIndex);
                }}
                className={cn(
                  "rounded-[6px] transition-shadow",
                  overDisplayIndex === displayIndex &&
                    "shadow-[0_0_0_2px_rgba(168,132,67,0.35)]",
                )}
              >
                <LayerRow
                  element={element}
                  displayIndex={displayIndex}
                  selected={element.id === selectedId}
                  onSelect={() => selectElement(element.id)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function LayerRow({
  element,
  displayIndex,
  selected,
  onSelect,
}: {
  element: EditorElement;
  displayIndex: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const toggleHidden = useEditorStore((state) => state.toggleHidden);
  const toggleLocked = useEditorStore((state) => state.toggleLocked);
  const deleteElement = useEditorStore((state) => state.deleteElement);
  const renameElement = useEditorStore((state) => state.renameElement);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(element.name);

  const Icon = TYPE_ICON[element.type];

  const startEditing = () => {
    setDraft(element.name);
    setEditing(true);
  };

  const commit = () => {
    const name = draft.trim();
    if (name && name !== element.name) renameElement(element.id, name);
    setEditing(false);
  };

  return (
    <div
      className={cn(
        "group flex h-9 items-center gap-1 rounded-[6px] border px-1 transition-colors",
        selected
          ? "border-[#e3d5b8] bg-[#f7f1e4]"
          : "border-transparent hover:border-[#ece5d6] hover:bg-[#faf6ed]",
        element.hidden && "opacity-60",
      )}
    >
      <button
        type="button"
        draggable
        title="Drag to reorder layer"
        aria-label={`Reorder ${element.name}`}
        onDragStart={(event: DragEvent<HTMLButtonElement>) => {
          event.dataTransfer.setData(LAYER_DRAG_TYPE, element.id);
          event.dataTransfer.effectAllowed = "move";
        }}
        className="flex h-7 w-4 shrink-0 cursor-grab items-center justify-center text-[#b8b4aa] opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
        title={`${typeLabel(element.type)} · ${element.name}`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-[#8b8f9a]" aria-hidden="true" />
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
              } else if (event.key === "Escape") {
                event.preventDefault();
                setEditing(false);
              }
            }}
            className="h-6 min-w-0 flex-1 rounded border border-[#a88443] bg-[#fffefb] px-1 text-[12px] text-[#171f33] outline-none"
            aria-label="Layer name"
          />
        ) : (
          <span
            onDoubleClick={(event) => {
              event.stopPropagation();
              startEditing();
            }}
            className="truncate text-[12px] font-medium text-[#171f33]"
          >
            {element.name}
          </span>
        )}
      </button>

      <LayerAction
        label={element.hidden ? "Show layer" : "Hide layer"}
        onClick={() => toggleHidden(element.id)}
      >
        {element.hidden ? (
          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </LayerAction>
      <LayerAction
        label={element.locked ? "Unlock layer" : "Lock layer"}
        active={element.locked}
        onClick={() => toggleLocked(element.id)}
      >
        {element.locked ? (
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </LayerAction>
      <LayerAction
        label="Delete layer"
        danger
        onClick={() => deleteElement(element.id)}
      >
        <Trash className="h-3.5 w-3.5" aria-hidden="true" />
      </LayerAction>

      <span className="sr-only">Layer {displayIndex + 1}</span>
    </div>
  );
}

function LayerAction({
  label,
  onClick,
  active,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "flex h-7 w-6 shrink-0 items-center justify-center rounded-[4px] transition-colors",
        active
          ? "text-[#8a6a2f]"
          : "text-[#9a978d] hover:bg-[#f0e9db] hover:text-[#171f33]",
        danger && "hover:bg-[#fdf2ef] hover:text-[#9d3c2b]",
      )}
    >
      {children}
    </button>
  );
}