import { useState, useRef } from "react";
import { Group, Layer, Rect, Stage, Text, Circle } from "react-konva";
import { apiFetch } from "../lib/api";

interface Template {
  id: string;
  page: number;
  width: number;
  height: number;
  rotation: number;
  pageCount: number;
}

interface Element {
  id: string;
  type: "text" | "certId" | "qr";
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  source: string;
}

export default function Editor() {
  const [template, setTemplate] = useState<Template | null>(null);
  const [elements, setElements] = useState<Element[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleTemplateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("page", "0");

      const result = await apiFetch<Template>("/api/templates", {
        method: "POST",
        body: formData,
      });

      setTemplate(result);
      
      const defaultElements: Element[] = [
        {
          id: "elem-1",
          type: "text",
          x: 100,
          y: 120,
          width: 300,
          height: 60,
          label: "Recipient Name",
          source: "column:name",
        },
        {
          id: "elem-2",
          type: "certId",
          x: 100,
          y: 220,
          width: 200,
          height: 40,
          label: "CERT-0001",
          source: "pattern:CERT-{YYYY}-{seq:4}",
        },
        {
          id: "elem-3",
          type: "qr",
          x: result.width - 200,
          y: result.height - 200,
          width: 120,
          height: 120,
          label: "QR Code",
          source: "verifyLink",
        },
      ];
      setElements(defaultElements);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload template");
    } finally {
      setUploading(false);
    }
  };

  const handleDragEnd = (id: string, x: number, y: number) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, x, y } : el)),
    );
  };

  const addElement = (type: Element["type"]) => {
    const newElement: Element = {
      id: `elem-${Date.now()}`,
      type,
      x: 100,
      y: 100,
      width: type === "qr" ? 120 : 200,
      height: type === "qr" ? 120 : 40,
      label: type === "text" ? "Text" : type === "certId" ? "CERT-0001" : "QR Code",
      source: type === "text" ? "column:name" : type === "certId" ? "pattern:CERT-{seq:4}" : "verifyLink",
    };
    setElements((prev) => [...prev, newElement]);
    setSelectedId(newElement.id);
  };

  const deleteElement = (id: string) => {
    setElements((prev) => prev.filter((el) => el.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const stageWidth = template ? template.width : 842;
  const stageHeight = template ? template.height : 595;

  return (
    <div className="flex h-[calc(100vh-10rem)] gap-8">
      {/* Left sidebar */}
      <aside className="w-80 shrink-0 space-y-8 overflow-y-auto">
        {/* Template upload */}
        <div>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-text-secondary">Template</h2>
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              onChange={handleTemplateUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-surface-secondary p-8 transition-all hover:border-brand hover:bg-surface disabled:opacity-40"
            >
              <svg className="mb-3 h-10 w-10 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <span className="text-sm font-medium text-text">
                {uploading ? "Uploading..." : "Upload PDF"}
              </span>
              <span className="mt-1 text-xs text-text-muted">Max 2 MB</span>
            </button>
            
            {template && (
              <div className="rounded-2xl bg-surface-secondary p-4">
                <p className="text-sm font-medium text-text">Template uploaded</p>
                <p className="mt-1 text-xs text-text-secondary">
                  Page {template.page + 1} of {template.pageCount} · {Math.round(template.width)}×{Math.round(template.height)} pt
                </p>
              </div>
            )}
            
            {error && (
              <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Data upload */}
        <div>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-text-secondary">Data</h2>
          <div className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-surface-secondary p-8 transition-all hover:border-brand hover:bg-surface">
              <svg className="mb-3 h-10 w-10 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span className="text-sm font-medium text-text">Upload CSV or Excel</span>
              <span className="mt-1 text-xs text-text-muted">.csv, .xlsx</span>
              <input type="file" accept=".csv,.xlsx" className="hidden" />
            </label>
            <div className="rounded-2xl bg-surface-secondary p-4">
              <p className="text-sm font-medium text-text-muted">No data imported</p>
              <p className="mt-1 text-xs text-text-muted">Import a spreadsheet to populate certificate fields.</p>
            </div>
          </div>
        </div>

        {/* Element palette */}
        <div>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-text-secondary">Elements</h2>
          <div className="space-y-3">
            <button
              onClick={() => addElement("text")}
              disabled={!template}
              className="flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left transition-all hover:bg-surface-secondary disabled:opacity-40"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-secondary">
                <svg className="h-5 w-5 text-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium">Text</p>
                <p className="text-xs text-text-secondary">Recipient name, title, etc.</p>
              </div>
            </button>
            <button
              onClick={() => addElement("certId")}
              disabled={!template}
              className="flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left transition-all hover:bg-surface-secondary disabled:opacity-40"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-secondary">
                <svg className="h-5 w-5 text-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium">Certificate ID</p>
                <p className="text-xs text-text-secondary">Unique identifier</p>
              </div>
            </button>
            <button
              onClick={() => addElement("qr")}
              disabled={!template}
              className="flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left transition-all hover:bg-surface-secondary disabled:opacity-40"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-secondary">
                <svg className="h-5 w-5 text-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v1m6 11h2m-6 11h2m-6-15h2m-6 11h2m-6-7h2m14-3h2m-2 6h2m-6-11h2m-6 15h2m-6-11h2m14-3h2" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium">QR Code</p>
                <p className="text-xs text-text-secondary">Verification link</p>
              </div>
            </button>
          </div>
        </div>
      </aside>

      {/* Center: canvas */}
      <div className="flex-1 overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-medium">Canvas</h2>
            {template ? (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                Template loaded
              </span>
            ) : (
              <span className="rounded-full bg-surface-secondary px-3 py-1 text-xs text-text-secondary">
                No template
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-secondary text-xs px-4 py-2">
              <svg className="mr-1.5 inline h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
              </svg>
              Zoom In
            </button>
            <button className="btn-secondary text-xs px-4 py-2">
              <svg className="mr-1.5 inline h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7" />
              </svg>
              Zoom Out
            </button>
          </div>
        </div>
        <div className="flex h-[calc(100%-4rem)] items-center justify-center overflow-auto bg-surface-secondary p-12">
          {template ? (
            <div className="rounded-2xl bg-white shadow-sm">
              <Stage width={stageWidth} height={stageHeight}>
                <Layer>
                  <Rect width={stageWidth} height={stageHeight} fill="#ffffff" />
                  <Rect
                    width={stageWidth}
                    height={stageHeight}
                    stroke="#d2d2d7"
                    strokeWidth={1}
                    listening={false}
                  />

                  {Array.from({ length: Math.floor(stageWidth / 50) }).map((_, i) => (
                    <Rect
                      key={"v-" + i}
                      x={(i + 1) * 50}
                      y={0}
                      width={1}
                      height={stageHeight}
                      fill="#f5f5f7"
                      listening={false}
                    />
                  ))}
                  {Array.from({ length: Math.floor(stageHeight / 50) }).map((_, i) => (
                    <Rect
                      key={"h-" + i}
                      x={0}
                      y={(i + 1) * 50}
                      width={stageWidth}
                      height={1}
                      fill="#f5f5f7"
                      listening={false}
                    />
                  ))}

                  {elements.map((element) => {
                    const isSelected = element.id === selectedId;
                    return (
                      <Group
                        key={element.id}
                        x={element.x}
                        y={element.y}
                        draggable
                        onClick={() => setSelectedId(element.id)}
                        onTap={() => setSelectedId(element.id)}
                        onDragEnd={(e) => {
                          handleDragEnd(element.id, e.target.x(), e.target.y());
                        }}
                      >
                        <Rect
                          width={element.width}
                          height={element.height}
                          fill={isSelected ? "#eff6ff" : "#f5f5f7"}
                          stroke={isSelected ? "#0071e3" : "#d2d2d7"}
                          strokeWidth={isSelected ? 2 : 1}
                          cornerRadius={8}
                        />

                        {element.type === "text" && (
                          <Text
                            x={16}
                            y={16}
                            text={element.label}
                            fontSize={18}
                            fontStyle="600"
                            fill="#1d1d1f"
                            width={element.width - 32}
                          />
                        )}
                        {element.type === "certId" && (
                          <Text
                            x={16}
                            y={16}
                            text={element.label}
                            fontSize={14}
                            fontFamily="SF Mono, monospace"
                            fill="#6e6e73"
                            width={element.width - 32}
                          />
                        )}
                        {element.type === "qr" && (
                          <>
                            <Rect
                              x={20}
                              y={20}
                              width={element.width - 40}
                              height={element.height - 40}
                              fill="#ffffff"
                              stroke="#d2d2d7"
                              strokeWidth={1}
                              cornerRadius={4}
                            />
                            {Array.from({ length: 5 }).map((_, row) =>
                              Array.from({ length: 5 }).map((_, col) => (
                                <Rect
                                  key={"qr-" + row + "-" + col}
                                  x={25 + col * ((element.width - 50) / 5)}
                                  y={25 + row * ((element.height - 50) / 5)}
                                  width={(element.width - 50) / 6}
                                  height={(element.height - 50) / 6}
                                  fill={(row + col) % 2 === 0 ? "#1d1d1f" : "#ffffff"}
                                  cornerRadius={1}
                                />
                              )),
                            )}
                          </>
                        )}

                        {isSelected && (
                          <>
                            <Circle x={0} y={0} radius={5} fill="#0071e3" stroke="#ffffff" strokeWidth={2} />
                            <Circle x={element.width} y={0} radius={5} fill="#0071e3" stroke="#ffffff" strokeWidth={2} />
                            <Circle x={0} y={element.height} radius={5} fill="#0071e3" stroke="#ffffff" strokeWidth={2} />
                            <Circle x={element.width} y={element.height} radius={5} fill="#0071e3" stroke="#ffffff" strokeWidth={2} />
                          </>
                        )}
                      </Group>
                    );
                  })}
                </Layer>
              </Stage>
            </div>
          ) : (
            <div className="text-center">
              <svg className="mx-auto h-20 w-20 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="mt-6 text-lg font-medium text-text-muted">Upload a PDF template to start</p>
              <p className="mt-2 text-sm text-text-muted">Your certificate design will appear here</p>
            </div>
          )}
        </div>
      </div>

      {/* Right sidebar: properties */}
      <aside className="w-80 shrink-0 overflow-y-auto">
        <div className="space-y-8">
          <div>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-text-secondary">Properties</h2>
            {selectedId ? (
              <div className="rounded-2xl bg-surface-secondary p-6 space-y-4">
                {(() => {
                  const element = elements.find((el) => el.id === selectedId);
                  if (!element) return null;
                  return (
                    <>
                      <div>
                        <label className="text-xs font-medium text-text-secondary">Type</label>
                        <p className="mt-1 text-sm font-medium capitalize">{element.type}</p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-secondary">Position</label>
                        <p className="mt-1 text-sm font-mono">
                          x: {Math.round(element.x)}, y: {Math.round(element.y)}
                        </p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-secondary">Size</label>
                        <p className="mt-1 text-sm font-mono">
                          {Math.round(element.width)} × {Math.round(element.height)} pt
                        </p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-secondary">Source</label>
                        <p className="mt-1 text-xs font-mono text-text-secondary">{element.source}</p>
                      </div>
                      <button
                        onClick={() => deleteElement(element.id)}
                        className="btn-secondary w-full text-xs"
                      >
                        Delete Element
                      </button>
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="rounded-2xl bg-surface-secondary p-6 text-center">
                <p className="text-sm font-medium text-text-muted">No element selected</p>
                <p className="mt-1 text-xs text-text-muted">Click an element on the canvas to edit its properties.</p>
              </div>
            )}
          </div>

          <div>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-text-secondary">Actions</h2>
            <div className="space-y-3">
              <button className="btn-primary w-full" disabled={!template || elements.length === 0}>
                <svg className="mr-2 inline h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Generate Certificates
              </button>
              <button className="btn-secondary w-full" disabled>
                <svg className="mr-2 inline h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                Download ZIP
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
