import {
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Hash,
  Image as ImageIcon,
  LoaderCircle,
  QrCode,
  Trash,
  Type,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ElementSource, ElementType } from "@certora/shared";
import {
  FONT_OPTIONS,
  resolveSource,
  type EditorElement,
} from "./model";
import { useEditorStore } from "./store";
import {
  Field,
  IconButton,
  NumberField,
  SectionHeading,
  Segmented,
  Select,
  cn,
} from "./ui";

const TYPE_ICON: Record<ElementType, typeof Type> = {
  text: Type,
  image: ImageIcon,
  certId: Hash,
  qr: QrCode,
};

type SourceMode = "column" | "fixed" | "pattern" | "verifyLink" | "link" | "random";

export function Inspector() {
  const selected = useEditorStore((state) =>
    state.elements.find((element) => element.id === state.selectedId) ?? null,
  );

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-[#e8e0cf] bg-[#fffefb]">
      <div className="flex h-12 shrink-0 items-center border-b border-[#e8e0cf] px-4">
        <SectionHeading>Inspector</SectionHeading>
      </div>
      <div className="ed-scroll min-h-0 flex-1 overflow-y-auto p-4">
        {selected ? <ElementInspector element={selected} /> : <PageInspector />}
      </div>
    </aside>
  );
}

function PageInspector() {
  const template = useEditorStore((state) => state.template);
  const elements = useEditorStore((state) => state.elements);
  const selectElement = useEditorStore((state) => state.selectElement);
  const data = useEditorStore((state) => state.data);

  return (
    <div className="space-y-6">
      <section>
        <SectionHeading>Page</SectionHeading>
        {template ? (
          <div className="mt-2 rounded-lg border border-[#e8e0cf] bg-[#faf6ed] px-3 py-2.5">
            <p className="text-[13px] font-medium text-[#171f33]">
              {Math.round(template.width)} × {Math.round(template.height)} pt
            </p>
            <p className="mt-0.5 text-[11px] text-[#8b8f9a]">
              {formatMm(template.width)} × {formatMm(template.height)} mm · Page{" "}
              {template.page + 1}
            </p>
          </div>
        ) : (
          <p className="mt-2 rounded-lg border border-dashed border-[#e8e0cf] px-3 py-3 text-[12px] leading-5 text-[#8b8f9a]">
            No page loaded. Upload a PDF template to see its size.
          </p>
        )}
      </section>

      {elements.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <SectionHeading>Elements</SectionHeading>
            <span className="text-[10px] text-[#9a978d]">{elements.length}</span>
          </div>
          <div className="space-y-1">
            {[...elements].reverse().slice(0, 6).map((element) => (
              <button
                key={element.id}
                type="button"
                onClick={() => selectElement(element.id)}
                className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[12px] text-[#5b6070] transition-colors hover:bg-[#faf6ed] hover:text-[#171f33]"
              >
                <span className="h-1 w-1 rounded-full bg-[#d8c59e]" />
                <span className="truncate">{element.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionHeading>Get started</SectionHeading>
        <ol className="mt-2 space-y-3">
          {[
            "Upload a PDF template and your spreadsheet.",
            "Add elements, then map columns or write fixed values.",
            data.rows.length > 0
              ? "Preview rows, then save and generate."
              : "Upload data to preview real rows.",
          ].map((step, index) => (
            <li key={step} className="flex gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#e3d8c2] bg-[#faf6ed] text-[10px] font-medium text-[#8a6a2f]">
                {index + 1}
              </span>
              <span className="text-[12px] leading-5 text-[#5b6070]">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <p className="rounded-lg border border-[#ece5d6] bg-[#faf6ed] px-3 py-2 text-[11px] leading-4 text-[#8b8f9a]">
        Select an element on the canvas or in Layers to edit its position, value
        and style.
      </p>
    </div>
  );
}

function ElementInspector({ element }: { element: EditorElement }) {
  const template = useEditorStore((state) => state.template);
  const data = useEditorStore((state) => state.data);
  const updateElement = useEditorStore((state) => state.updateElement);
  const beginHistory = useEditorStore((state) => state.beginHistory);
  const deleteElement = useEditorStore((state) => state.deleteElement);
  const uploadImage = useEditorStore((state) => state.uploadImage);
  const uploadingImage = useEditorStore((state) => state.uploadingImage);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const Icon = TYPE_ICON[element.type];
  const pageWidth = template?.width ?? 1000;
  const pageHeight = template?.height ?? 700;
  const resolved = resolveSource(element, data);
  const mode = sourceMode(element);
  const showText = element.type === "text" || element.type === "certId";

  const align = (horizontal: "left" | "center" | "right" | "top" | "middle" | "bottom") => {
    beginHistory();
    const patch: Partial<EditorElement> = {};
    if (horizontal === "left") patch.x = 0;
    if (horizontal === "right") patch.x = Math.max(0, pageWidth - element.width);
    if (horizontal === "center") patch.x = Math.max(0, (pageWidth - element.width) / 2);
    if (horizontal === "top") patch.y = 0;
    if (horizontal === "bottom") patch.y = Math.max(0, pageHeight - element.height);
    if (horizontal === "middle") patch.y = Math.max(0, (pageHeight - element.height) / 2);
    updateElement(element.id, patch);
  };

  const setSource = (source: ElementSource, sourceMode: "fixed" | "link" = "fixed") => {
    beginHistory();
    updateElement(element.id, { source, sourceMode });
  };

  const handleMode = (next: SourceMode) => {
    switch (next) {
      case "column":
        setSource({ kind: "column", column: data.columns[0] ?? "" });
        break;
      case "fixed":
        setSource({ kind: "static", value: "" }, "fixed");
        break;
      case "pattern":
        setSource({ kind: "pattern", pattern: "CERT-{YYYY}-{seq:4}" });
        break;
      case "verifyLink":
        setSource({ kind: "verifyLink" });
        break;
      case "link":
        setSource(
          { kind: "static", value: "https://certora.shovan04.in/verify/" },
          "link",
        );
        break;
      case "random":
        setSource({ kind: "random", length: 8 });
        break;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#e3d8c2] bg-[#f7f1e4] text-[#8a6a2f]">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-[#171f33]">
            {element.name}
          </p>
          <p className="text-[11px] text-[#8b8f9a]">
            {element.locked ? "Locked layer" : typeName(element.type)}
          </p>
        </div>
      </div>

      <section>
        <SectionHeading>Align to page</SectionHeading>
        <div className="mt-2 flex items-center justify-between gap-1">
          <div className="flex gap-1">
            <AlignButton label="Align left" onClick={() => align("left")}>
              <AlignHorizontalJustifyStart className="h-4 w-4" />
            </AlignButton>
            <AlignButton label="Align centre" onClick={() => align("center")}>
              <AlignHorizontalJustifyCenter className="h-4 w-4" />
            </AlignButton>
            <AlignButton label="Align right" onClick={() => align("right")}>
              <AlignHorizontalJustifyEnd className="h-4 w-4" />
            </AlignButton>
          </div>
          <span aria-hidden="true" className="h-5 w-px bg-[#e8e0cf]" />
          <div className="flex gap-1">
            <AlignButton label="Align top" onClick={() => align("top")}>
              <AlignVerticalJustifyStart className="h-4 w-4" />
            </AlignButton>
            <AlignButton label="Align middle" onClick={() => align("middle")}>
              <AlignVerticalJustifyCenter className="h-4 w-4" />
            </AlignButton>
            <AlignButton label="Align bottom" onClick={() => align("bottom")}>
              <AlignVerticalJustifyEnd className="h-4 w-4" />
            </AlignButton>
          </div>
        </div>
      </section>

      <section>
        <SectionHeading>Position & size</SectionHeading>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <NumberField
            label="X"
            value={element.x}
            onChange={(value) => updateElement(element.id, { x: value })}
            onFocus={beginHistory}
          />
          <NumberField
            label="Y"
            value={element.y}
            onChange={(value) => updateElement(element.id, { y: value })}
            onFocus={beginHistory}
          />
          <NumberField
            label="W"
            value={element.width}
            min={8}
            onChange={(value) =>
              updateElement(element.id, { width: Math.max(8, value) })
            }
            onFocus={beginHistory}
          />
          <NumberField
            label="H"
            value={element.height}
            min={8}
            onChange={(value) =>
              updateElement(element.id, { height: Math.max(8, value) })
            }
            onFocus={beginHistory}
          />
        </div>
      </section>

      {element.type === "image" && (
        <section>
          <SectionHeading>Image</SectionHeading>
          <input
            ref={imageInputRef}
            type="file"
            aria-label="Image file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void uploadImage(element.id, file);
            }}
          />
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            disabled={uploadingImage}
            className="ed-btn ed-btn-outline mt-2 w-full"
          >
            {uploadingImage ? (
              <LoaderCircle className="ed-spin h-4 w-4" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            {element.previewUrl ? "Replace image" : "Upload image"}
          </button>
          <p className="mt-1.5 text-[11px] leading-4 text-[#8b8f9a]">
            PNG, JPG or SVG. A mapped column can also supply image URLs.
          </p>
        </section>
      )}

      <section>
        <SectionHeading>Value source</SectionHeading>
        <div className="mt-2 space-y-2">
          <Select
            value={mode}
            onChange={(value) => handleMode(value as SourceMode)}
            ariaLabel="Value source"
          >
            <option value="column" disabled={data.columns.length === 0}>
              Column{data.columns.length === 0 ? " · upload data first" : ""}
            </option>
            <option value="fixed">Fixed value</option>
            <option value="pattern">Pattern</option>
            {element.type === "qr" && (
              <>
                <option value="verifyLink">Verification link</option>
                <option value="link">Custom link</option>
                <option value="random">Random value</option>
              </>
            )}
          </Select>

          {mode === "column" &&
            (data.columns.length > 0 ? (
              <Select
                value={element.source.kind === "column" ? element.source.column : ""}
                onChange={(column) =>
                  setSource({ kind: "column", column })
                }
                ariaLabel="Column"
              >
                {data.columns.map((column) => (
                  <option key={column} value={column}>
                    {column}
                  </option>
                ))}
              </Select>
            ) : (
              <p className="rounded-lg border border-dashed border-[#e8e0cf] px-3 py-2 text-[11px] text-[#8b8f9a]">
                Upload data first to map a column.
              </p>
            ))}

          {(mode === "fixed" || mode === "link") && (
            <input
              value={element.source.kind === "static" ? element.source.value : ""}
              onChange={(event) =>
                updateElement(element.id, {
                  source: { kind: "static", value: event.target.value },
                  sourceMode: mode === "link" ? "link" : "fixed",
                })
              }
              onFocus={beginHistory}
              placeholder={mode === "link" ? "https://…" : "Type a fixed value"}
              className="ed-input w-full"
              aria-label={mode === "link" ? "Custom link" : "Fixed value"}
            />
          )}

          {mode === "pattern" && (
            <input
              value={element.source.kind === "pattern" ? element.source.pattern : ""}
              onChange={(event) =>
                updateElement(element.id, {
                  source: { kind: "pattern", pattern: event.target.value },
                  sourceMode: "fixed",
                })
              }
              onFocus={beginHistory}
              placeholder="CERT-{YYYY}-{seq:4}"
              spellCheck={false}
              className="ed-input w-full font-mono text-[12px]"
              aria-label="Pattern"
            />
          )}

          {mode === "verifyLink" && (
            <input
              value={resolved}
              readOnly
              className="ed-input w-full text-[12px] text-[#5b6070]"
              aria-label="Verification link"
            />
          )}

          {mode === "random" && element.source.kind === "random" && (
            <Field label="Length" htmlFor={`random-${element.id}`}>
              <input
                id={`random-${element.id}`}
                type="number"
                min={4}
                max={64}
                value={element.source.length}
                onChange={(event) => {
                  const length = Number(event.target.value);
                  if (!Number.isFinite(length)) return;
                  updateElement(element.id, {
                    source: {
                      kind: "random",
                      length: Math.min(64, Math.max(4, Math.round(length))),
                    },
                  });
                }}
                onFocus={beginHistory}
                className="ed-input ed-number w-full"
              />
            </Field>
          )}

          {mode === "pattern" && (
            <p className="text-[10px] leading-4 text-[#9a978d]">
              Tokens: <span className="font-mono">{"{col:name}"}</span>,{" "}
              <span className="font-mono">{"{seq:4}"}</span>,{" "}
              <span className="font-mono">{"{YYYY}"}</span>,{" "}
              <span className="font-mono">{"{rand:6}"}</span>
            </p>
          )}

          {resolved && element.type !== "image" && (
            <p className="truncate rounded-[6px] bg-[#faf6ed] px-2.5 py-1.5 text-[11px] text-[#5b6070]" title={resolved}>
              {resolved}
            </p>
          )}
        </div>
      </section>

      {showText && (
        <>
          <section>
            <SectionHeading>Typography</SectionHeading>
            <div className="mt-2 space-y-2.5">
              <Select
                value={element.style.fontFamily}
                onChange={(fontFamily) =>
                  updateElement(element.id, {
                    style: { ...element.style, fontFamily },
                  })
                }
                ariaLabel="Font"
              >
                {FONT_OPTIONS.map((font) => (
                  <option key={font} value={font}>
                    {font}
                  </option>
                ))}
              </Select>

              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Size"
                  value={element.style.fontSize}
                  min={1}
                  max={400}
                  onChange={(value) =>
                    updateElement(element.id, {
                      style: {
                        ...element.style,
                        fontSize: Math.max(1, Math.round(value)),
                      },
                    })
                  }
                  onFocus={beginHistory}
                />
                <div>
                  <label className="ed-label" htmlFor={`weight-${element.id}`}>
                    Weight
                  </label>
                  <Select
                    value={element.style.fontWeight}
                    onChange={(fontWeight) =>
                      updateElement(element.id, {
                        style: {
                          ...element.style,
                          fontWeight: fontWeight as typeof element.style.fontWeight,
                        },
                      })
                    }
                    ariaLabel="Weight"
                  >
                    <option value="normal">Regular</option>
                    <option value="500">Medium</option>
                    <option value="600">Semibold</option>
                    <option value="bold">Bold</option>
                  </Select>
                </div>
              </div>

              <div>
                <span className="ed-label">Text alignment</span>
                <Segmented
                  label="Text alignment"
                  value={element.style.align}
                  onChange={(align) =>
                    updateElement(element.id, {
                      style: {
                        ...element.style,
                        align: align as typeof element.style.align,
                      },
                    })
                  }
                  options={[
                    { value: "left", label: "Left" },
                    { value: "center", label: "Center" },
                    { value: "right", label: "Right" },
                  ]}
                />
              </div>

              <label className="flex items-center gap-2 text-[12px] text-[#5b6070]">
                <input
                  type="checkbox"
                  checked={element.style.autoShrink}
                  onChange={(event) => {
                    beginHistory();
                    updateElement(element.id, {
                      style: {
                        ...element.style,
                        autoShrink: event.target.checked,
                      },
                    });
                  }}
                  className="ed-checkbox"
                />
                Shrink text to fit the box
              </label>
            </div>
          </section>

          <section>
            <SectionHeading>Colour</SectionHeading>
            <ColorField
              value={element.style.color}
              onChange={(color) =>
                updateElement(element.id, {
                  style: { ...element.style, color },
                })
              }
              onFocus={beginHistory}
            />
          </section>
        </>
      )}

      <button
        type="button"
        onClick={() => deleteElement(element.id)}
        className="ed-btn w-full border border-[#ecd9d2] bg-[#fffefb] text-[#9d3c2b] hover:bg-[#fdf2ef]"
      >
        <Trash className="h-4 w-4" aria-hidden="true" />
        Delete element
      </button>
    </div>
  );
}

function AlignButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <IconButton label={label} onClick={onClick} className="h-8 w-8 border-[#e8e0cf]">
      {children}
    </IconButton>
  );
}

function ColorField({
  value,
  onChange,
  onFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  onFocus: () => void;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    if (/^#[0-9a-fA-F]{6}$/.test(draft)) {
      onChange(draft.toLowerCase());
    } else {
      setDraft(value);
    }
  };

  return (
    <div className="mt-2 flex gap-2">
      <input
        type="color"
        value={value}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-10 cursor-pointer rounded-[6px] border border-[#e8e0cf] bg-[#fffefb] p-0.5"
        aria-label="Colour picker"
      />
      <input
        value={draft}
        onFocus={onFocus}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
        }}
        className="ed-input w-full font-mono text-[12px] uppercase"
        aria-label="Colour hex"
      />
    </div>
  );
}

function sourceMode(element: EditorElement): SourceMode {
  switch (element.source.kind) {
    case "column":
      return "column";
    case "static":
      return element.sourceMode === "link" ? "link" : "fixed";
    case "pattern":
      return "pattern";
    case "verifyLink":
      return "verifyLink";
    case "random":
      return "random";
  }
}

function typeName(type: ElementType): string {
  switch (type) {
    case "text":
      return "Text element";
    case "image":
      return "Image element";
    case "certId":
      return "Certificate ID";
    case "qr":
      return "QR code";
  }
}

function formatMm(points: number): string {
  return (points * 0.352778).toFixed(0);
}

// Keep the imported helper available for future colour presets.
void cn;