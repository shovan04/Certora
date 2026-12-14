import * as pdfjsLib from "pdfjs-dist";
import { apiUrl } from "../../lib/api-base";
import type Konva from "konva";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  Stage,
  Text,
  Transformer,
} from "react-konva";
import type { ElementType } from "@certora/shared";
import {
  ELEMENT_DRAG_TYPE,
  MAX_ZOOM,
  MIN_ZOOM,
  clamp,
  elementSize,
  fitFontSize,
  qrMatrix,
  resolveSource,
  snapPosition,
  type DataSet,
  type EditorElement,
  type Template,
} from "./model";
import { useEditorStore } from "./store";
import { cn } from "./ui";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

const NAVY = "#171f33";
const GOLD = "#a88443";

function nodeId(id: string): string {
  return `node-${id}`;
}

export function CanvasStage() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);

  const template = useEditorStore((state) => state.template);
  const elements = useEditorStore((state) => state.elements);
  const selectedId = useEditorStore((state) => state.selectedId);
  const data = useEditorStore((state) => state.data);
  const zoom = useEditorStore((state) => state.zoom);
  const pan = useEditorStore((state) => state.pan);
  const autoFit = useEditorStore((state) => state.autoFit);
  const guides = useEditorStore((state) => state.guides);
  const setView = useEditorStore((state) => state.setView);
  const setGuides = useEditorStore((state) => state.setGuides);
  const selectElement = useEditorStore((state) => state.selectElement);
  const updateElement = useEditorStore((state) => state.updateElement);
  const beginHistory = useEditorStore((state) => state.beginHistory);
  const addElement = useEditorStore((state) => state.addElement);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [spaceDown, setSpaceDown] = useState(false);
  const [panning, setPanning] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const pdfImage = usePdfImage(template);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setSize({
        width: Math.round(entry.contentRect.width),
        height: Math.round(entry.contentRect.height),
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || isTypingTarget(event.target)) return;
      if (!event.repeat) setSpaceDown(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") setSpaceDown(false);
    };
    const onBlur = () => setSpaceDown(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    if (!template || size.width === 0 || size.height === 0) return;
    if (!autoFit) return;
    const padding = 104;
    const fit = Math.min(
      (size.width - padding) / template.width,
      (size.height - padding) / template.height,
      1,
    );
    setView(clamp(fit, MIN_ZOOM, MAX_ZOOM), { x: 0, y: 0 }, true);
  }, [autoFit, template, size.width, size.height, setView]);

  const offsetX = template ? (size.width - template.width * zoom) / 2 + pan.x : 0;
  const offsetY = template
    ? (size.height - template.height * zoom) / 2 + pan.y
    : 0;

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element || !template) return;

    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const cursorX = event.clientX - rect.left;
      const cursorY = event.clientY - rect.top;
      const pageX = (cursorX - offsetX) / zoom;
      const pageY = (cursorY - offsetY) / zoom;
      const next = clamp(zoom * Math.exp(-event.deltaY * 0.0022), MIN_ZOOM, MAX_ZOOM);
      if (next === zoom) return;
      const nextOffsetX = (size.width - template.width * next) / 2;
      const nextOffsetY = (size.height - template.height * next) / 2;
      setView(next, {
        x: cursorX - nextOffsetX - pageX * next,
        y: cursorY - nextOffsetY - pageY * next,
      });
    };

    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [template, zoom, offsetX, offsetY, size.width, size.height, setView]);

  const elementTypeAt = (event: React.DragEvent) => {
    const raw = event.dataTransfer.getData(ELEMENT_DRAG_TYPE);
    if (raw === "text" || raw === "image" || raw === "certId" || raw === "qr") {
      return raw as ElementType;
    }
    return null;
  };

  return (
    <div
      ref={wrapperRef}
      className={cn(
        "ed-canvas-backdrop relative h-full w-full overflow-hidden",
        dragOver && "ring-2 ring-inset ring-[#a88443]/40",
      )}
      style={{ cursor: panning ? "grabbing" : spaceDown ? "grab" : "default" }}
      onPointerDown={(event) => {
        if (!spaceDown || event.button !== 0 || !template) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        panRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          panX: pan.x,
          panY: pan.y,
        };
        setPanning(true);
      }}
      onPointerMove={(event) => {
        const start = panRef.current;
        if (!start || start.pointerId !== event.pointerId) return;
        setView(zoom, {
          x: start.panX + event.clientX - start.startX,
          y: start.panY + event.clientY - start.startY,
        });
      }}
      onPointerUp={(event) => {
        if (panRef.current?.pointerId === event.pointerId) {
          panRef.current = null;
          setPanning(false);
        }
      }}
      onPointerCancel={() => {
        panRef.current = null;
        setPanning(false);
      }}
      onDragOver={(event) => {
        if (!template) return;
        if (event.dataTransfer.types.includes(ELEMENT_DRAG_TYPE)) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        setDragOver(false);
        if (!template) return;
        const type = elementTypeAt(event);
        if (!type) return;
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        const pageX = (event.clientX - rect.left - offsetX) / zoom;
        const pageY = (event.clientY - rect.top - offsetY) / zoom;
        const elementDim = elementSize(type);
        addElement(type, {
          x: pageX - elementDim.width / 2,
          y: pageY - elementDim.height / 2,
        });
      }}
    >
      {!template ? (
        <EmptyCanvas />
      ) : size.width > 0 && size.height > 0 ? (
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          onMouseDown={(event) => {
            if (event.target === event.target.getStage()) selectElement(null);
          }}
          onTouchStart={(event) => {
            if (event.target === event.target.getStage()) selectElement(null);
          }}
        >
          <Layer>
            <Group
              x={offsetX}
              y={offsetY}
              scaleX={zoom}
              scaleY={zoom}
              listening={!spaceDown}
            >
              <Rect
                width={template.width}
                height={template.height}
                fill="#fffdf8"
                shadowColor={NAVY}
                shadowBlur={48 / zoom}
                shadowOpacity={0.16}
                shadowOffsetY={20 / zoom}
                listening={false}
              />

              {pdfImage ? (
                <KonvaImage
                  image={pdfImage}
                  width={template.width}
                  height={template.height}
                  listening={false}
                />
              ) : (
                <Rect
                  width={template.width}
                  height={template.height}
                  fill="#ffffff"
                  listening={false}
                />
              )}

              {elements.map((element) => {
                if (element.hidden) return null;
                const selected = element.id === selectedId;
                return (
                  <Group
                    key={element.id}
                    id={nodeId(element.id)}
                    x={element.x}
                    y={element.y}
                    width={element.width}
                    height={element.height}
                    draggable={!element.locked}
                    onClick={() => selectElement(element.id)}
                    onTap={() => selectElement(element.id)}
                    onDragStart={() => beginHistory()}
                    onDragMove={(event) => {
                      const node = event.target;
                      const result = snapPosition(
                        node.x(),
                        node.y(),
                        element.width,
                        element.height,
                        template.width,
                        template.height,
                        elements.filter(
                          (other) => other.id !== element.id && !other.hidden,
                        ),
                        6 / zoom,
                      );
                      node.position({ x: result.x, y: result.y });
                      setGuides({ x: result.guideX, y: result.guideY });
                    }}
                    onDragEnd={(event) => {
                      const node = event.target;
                      setGuides({ x: null, y: null });
                      updateElement(element.id, {
                        x: Math.round(
                          clamp(node.x(), 0, Math.max(0, template.width - element.width)),
                        ),
                        y: Math.round(
                          clamp(node.y(), 0, Math.max(0, template.height - element.height)),
                        ),
                      });
                    }}
                    onTransformEnd={(event) => {
                      const node = event.target;
                      const scaleX = node.scaleX();
                      const scaleY = node.scaleY();
                      node.scaleX(1);
                      node.scaleY(1);
                      updateElement(element.id, {
                        x: Math.round(node.x()),
                        y: Math.round(node.y()),
                        width: Math.round(Math.max(8, element.width * scaleX)),
                        height: Math.round(Math.max(8, element.height * scaleY)),
                      });
                    }}
                  >
                    <Rect
                      width={element.width}
                      height={element.height}
                      fill="rgba(23,31,51,0.001)"
                    />
                    <ElementBody element={element} data={data} />
                    {selected && (
                      <SelectionOutline
                        width={element.width}
                        height={element.height}
                      />
                    )}
                    {selected && (
                      <NameTag
                        name={element.name}
                        width={element.width}
                        height={element.height}
                        zoom={zoom}
                      />
                    )}
                  </Group>
                );
              })}

              {guides.x !== null && (
                <Line
                  points={[guides.x, 0, guides.x, template.height]}
                  stroke={GOLD}
                  strokeWidth={1 / zoom}
                  dash={[5 / zoom, 5 / zoom]}
                  listening={false}
                />
              )}
              {guides.y !== null && (
                <Line
                  points={[0, guides.y, template.width, guides.y]}
                  stroke={GOLD}
                  strokeWidth={1 / zoom}
                  dash={[5 / zoom, 5 / zoom]}
                  listening={false}
                />
              )}

              <SelectionTransformer
                stageRef={stageRef}
                selectedId={selectedId}
                zoom={zoom}
              />
            </Group>
          </Layer>
        </Stage>
      ) : null}
    </div>
  );
}

function SelectionOutline({ width, height }: { width: number; height: number }) {
  return (
    <Rect
      width={width}
      height={height}
      stroke={NAVY}
      strokeWidth={1.5}
      strokeScaleEnabled={false}
      listening={false}
    />
  );
}

function NameTag({
  name,
  width,
  height,
  zoom,
}: {
  name: string;
  width: number;
  height: number;
  zoom: number;
}) {
  const inverse = 1 / zoom;
  const tagWidth = Math.min(220, Math.max(54, name.length * 6.4 + 16));
  const tagHeight = 20;
  const above = true;
  const y = above
    ? -tagHeight * inverse - 5 * inverse
    : height + 5 * inverse;

  return (
    <Group x={0} y={y} scaleX={inverse} scaleY={inverse} listening={false}>
      <Rect width={tagWidth} height={tagHeight} fill={GOLD} cornerRadius={3} />
      <Text
        text={name}
        width={tagWidth}
        height={tagHeight}
        padding={7}
        fontSize={11}
        fontFamily="Inter"
        fontStyle="normal"
        fill={NAVY}
        ellipsis
        wrap="none"
        verticalAlign="middle"
      />
    </Group>
  );
}

function SelectionTransformer({
  stageRef,
  selectedId,
  zoom,
}: {
  stageRef: RefObject<Konva.Stage | null>;
  selectedId: string | null;
  zoom: number;
}) {
  const transformerRef = useRef<Konva.Transformer>(null);
  const beginHistory = useEditorStore((state) => state.beginHistory);

  useEffect(() => {
    const stage = stageRef.current;
    const transformer = transformerRef.current;
    if (!stage || !transformer) return;
    const node = selectedId ? stage.findOne(`#${nodeId(selectedId)}`) : null;
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [stageRef, selectedId, zoom]);

  return (
    <Transformer
      ref={transformerRef}
      rotateEnabled={false}
      keepRatio={false}
      padding={2 / zoom}
      anchorSize={8 / zoom}
      anchorFill="#ffffff"
      anchorStroke={NAVY}
      anchorStrokeWidth={1.5 / zoom}
      anchorCornerRadius={1.5 / zoom}
      borderStroke={NAVY}
      borderStrokeWidth={1.5 / zoom}
      enabledAnchors={[
        "top-left",
        "top-center",
        "top-right",
        "middle-left",
        "middle-right",
        "bottom-left",
        "bottom-center",
        "bottom-right",
      ]}
      onTransformStart={() => beginHistory()}
      boundBoxFunc={(oldBox, newBox) =>
        newBox.width < 8 || newBox.height < 8 ? oldBox : newBox
      }
    />
  );
}

function ElementBody({
  element,
  data,
}: {
  element: EditorElement;
  data: DataSet;
}) {
  if (element.type === "image") {
    return <ImageBody element={element} data={data} />;
  }
  if (element.type === "qr") {
    return <QrBody element={element} data={data} />;
  }
  return <TextBody element={element} data={data} />;
}

function TextBody({ element, data }: { element: EditorElement; data: DataSet }) {
  const value = resolveSource(element, data);
  const fontSize = fitFontSize(
    value,
    element.style,
    element.width,
    element.height,
  );

  return (
    <Text
      width={element.width}
      height={element.height}
      text={value}
      fontSize={fontSize}
      fontFamily={element.style.fontFamily}
      fontStyle={element.style.fontWeight}
      fill={element.style.color}
      align={element.style.align}
      lineHeight={1.2}
      wrap="word"
      verticalAlign="top"
      listening={false}
    />
  );
}

function QrBody({ element, data }: { element: EditorElement; data: DataSet }) {
  const value = resolveSource(element, data);
  const modules = useMemo(() => qrMatrix(value, 21), [value]);
  const side = Math.min(element.width, element.height);
  const padding = side * 0.06;
  const moduleSize = (side - padding * 2) / modules.length;

  return (
    <Group listening={false}>
      <Rect width={element.width} height={element.height} fill="#ffffff" />
      {modules.map((row, y) =>
        row.map((filled, x) =>
          filled ? (
            <Rect
              key={`${x}-${y}`}
              x={padding + x * moduleSize}
              y={padding + y * moduleSize}
              width={moduleSize}
              height={moduleSize}
              fill={NAVY}
            />
          ) : null,
        ),
      )}
    </Group>
  );
}

function ImageBody({ element, data }: { element: EditorElement; data: DataSet }) {
  const resolved = resolveSource(element, data);
  const source =
    element.previewUrl ??
    (/^(https?:|data:|blob:)/i.test(resolved) ? resolved : null);
  const image = useHtmlImage(source);

  if (image) {
    return (
      <KonvaImage
        image={image}
        width={element.width}
        height={element.height}
        listening={false}
      />
    );
  }

  return (
    <Group listening={false}>
      <Rect
        width={element.width}
        height={element.height}
        fill="#f7f3ea"
        stroke="#d8c59e"
        strokeWidth={1}
        dash={[6, 4]}
      />
      <Text
        text="Image"
        width={element.width}
        height={element.height}
        align="center"
        verticalAlign="middle"
        fontSize={Math.max(10, Math.min(14, element.width / 8))}
        fontFamily="Inter"
        fill="#9a978d"
      />
    </Group>
  );
}

function useHtmlImage(src: string | null): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!src) {
      setImage(null);
      return;
    }
    const next = new window.Image();
    next.crossOrigin = "anonymous";
    next.onload = () => setImage(next);
    next.onerror = () => setImage(null);
    next.src = src;
    return () => {
      next.onload = null;
      next.onerror = null;
    };
  }, [src]);

  return image;
}

function usePdfImage(template: Template | null): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!template) {
      setImage(null);
      return;
    }
    let cancelled = false;

    const load = async () => {
      try {
        const response = await fetch(apiUrl(`/api/templates/${template.id}/preview`), {
          credentials: "include",
        });
        if (!response.ok) return;
        const pdf = await pdfjsLib.getDocument({
          data: await response.arrayBuffer(),
        }).promise;
        const page = await pdf.getPage(template.page + 1);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2, Math.max(1, 1400 / Math.max(base.width, base.height)));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) return;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport }).promise;
        const loaded = new window.Image();
        loaded.onload = () => {
          if (!cancelled) setImage(loaded);
        };
        loaded.src = canvas.toDataURL();
      } catch (error) {
        console.error("Failed to load PDF preview", error);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [template]);

  return image;
}

function EmptyCanvas() {
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadTemplate = useEditorStore((state) => state.uploadTemplate);
  const uploading = useEditorStore((state) => state.uploadingTemplate);
  const error = useEditorStore((state) => state.templateError);
  const [over, setOver] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) void uploadTemplate(file);
  };

  return (
    <div
      className="flex h-full items-center justify-center p-8"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        handleFiles(event.dataTransfer.files);
      }}
    >
      <div
        className={cn(
          "ed-empty-frame flex w-full max-w-[660px] flex-col items-center justify-center px-10 py-14 text-center",
          over && "is-over",
        )}
        style={{ aspectRatio: "1.414 / 1" }}
      >
        <div aria-hidden="true" className="mb-6 flex items-center gap-3 text-[#a88443]">
          <span className="h-px w-10 bg-[#d8c59e]" />
          <span className="h-1.5 w-1.5 rotate-45 bg-[#a88443]" />
          <span className="h-px w-10 bg-[#d8c59e]" />
        </div>

        <p className="ed-serif text-[27px] leading-tight text-[#171f33]">
          Upload a PDF template to start
        </p>
        <p className="mt-2 text-[13px] text-[#5b6070]">
          Your certificate page appears here. PDF, max 2 MB.
        </p>

        <input
          ref={inputRef}
          type="file"
          aria-label="Template PDF file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(event) => {
            const files = event.target.files;
            event.target.value = "";
            handleFiles(files);
          }}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="ed-btn ed-btn-outline mt-6 border-[#d8c59e] bg-[#fffdf8]"
        >
          {uploading ? "Uploading…" : "Choose file"}
        </button>
        <p className="mt-3 text-[11px] text-[#8b8f9a]">or drag and drop a PDF here</p>
        {error && (
          <p role="alert" className="mt-3 text-[11px] text-[#9d3c2b]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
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