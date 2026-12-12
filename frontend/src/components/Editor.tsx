import { useState, useRef, useEffect } from "react";
import { Group, Layer, Rect, Stage, Text, Circle, Image as KonvaImage } from "react-konva";
import * as pdfjsLib from "pdfjs-dist";

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface Template {
  id: string;
  page: number;
  width: number;
  height: number;
  rotation: number;
  pageCount: number;
}

interface ElementStyle {
  fontSize: number;
  fontFamily: string;
  fontWeight: string;
  color: string;
  align: "left" | "center" | "right";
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
  style: ElementStyle;
}

const defaultStyle: ElementStyle = {
  fontSize: 16,
  fontFamily: "Helvetica",
  fontWeight: "normal",
  color: "#1d1d1f",
  align: "left",
};

const fonts = [
  "Helvetica",
  "Arial",
  "Times New Roman",
  "Courier New",
  "Georgia",
  "Verdana",
  "SF Pro Display",
  "SF Mono",
];

type ResizeCorner = "tl" | "tr" | "bl" | "br" | null;

export default function Editor() {
  const [template, setTemplate] = useState<Template | null>(null);
  const [elements, setElements] = useState<Element[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);
  const [pdfImage, setPdfImage] = useState<HTMLImageElement | null>(null);
  const [dataColumns, setDataColumns] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [resizing, setResizing] = useState<{ corner: ResizeCorner; startX: number; startY: number; element: Element } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dataInputRef = useRef<HTMLInputElement>(null);

  // Keyboard event listener for delete/backspace
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        const target = e.target as HTMLElement;
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) {
          return;
        }
        e.preventDefault();
        deleteElement(selectedId);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedId]);

  // Global mouse event listeners for resize
  useEffect(() => {
    if (!resizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!resizing || !resizing.corner) return;

      const stage = document.querySelector(".konvajs-content");
      if (!stage) return;

      const rect = stage.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const dx = x - resizing.startX;
      const dy = y - resizing.startY;
      const { element, corner } = resizing;

      let newX = element.x;
      let newY = element.y;
      let newWidth = element.width;
      let newHeight = element.height;

      if (corner === "br") {
        newWidth = Math.max(50, element.width + dx);
        newHeight = Math.max(30, element.height + dy);
      } else if (corner === "bl") {
        newX = element.x + dx;
        newWidth = Math.max(50, element.width - dx);
        newHeight = Math.max(30, element.height + dy);
      } else if (corner === "tr") {
        newY = element.y + dy;
        newWidth = Math.max(50, element.width + dx);
        newHeight = Math.max(30, element.height - dy);
      } else if (corner === "tl") {
        newX = element.x + dx;
        newY = element.y + dy;
        newWidth = Math.max(50, element.width - dx);
        newHeight = Math.max(30, element.height - dy);
      }

      setElements((prev) =>
        prev.map((el) =>
          el.id === element.id
            ? { ...el, x: newX, y: newY, width: newWidth, height: newHeight }
            : el
        )
      );

      setResizing({
        ...resizing,
        startX: x,
        startY: y,
      });
    };

    const handleMouseUp = () => {
      setResizing(null);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [resizing]);

  // Load PDF preview
  useEffect(() => {
    if (!template) {
      setPdfImage(null);
      return;
    }

    const loadPdf = async () => {
      try {
        const response = await fetch(`/api/templates/${template.id}/preview`);
        if (!response.ok) return;
        
        const blob = await response.blob();
        const arrayBuffer = await blob.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const page = await pdf.getPage(template.page + 1);
        
        const viewport = page.getViewport({ scale: 1 });
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) return;
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        
        await page.render({
          canvas,
          viewport: viewport,
        }).promise;
        
        const img = new Image();
        img.src = canvas.toDataURL();
        setPdfImage(img);
      } catch (err) {
        console.error("Failed to load PDF preview:", err);
      }
    };

    loadPdf();
  }, [template]);

  const handleTemplateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("page", "0");

      const response = await fetch("/api/templates", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();
      
      if (!result.success) {
        throw new Error(result.error?.message || "Failed to upload template");
      }

      setTemplate(result.data);
      setElements([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload template");
    } finally {
      setUploading(false);
    }
  };

  const handleDataUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const mockColumns = ["name", "email", "id", "date", "course"];
    setDataColumns(mockColumns);
  };

  const handleDragEnd = (id: string, x: number, y: number) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, x, y } : el)),
    );
  };

  const handleResizeStart = (e: any, corner: ResizeCorner, element: Element) => {
    e.cancelBubble = true;
    
    const stage = document.querySelector(".konvajs-content");
    if (!stage) return;
    
    const rect = stage.getBoundingClientRect();
    const x = e.evt.clientX - rect.left;
    const y = e.evt.clientY - rect.top;
    
    setResizing({
      corner,
      startX: x,
      startY: y,
      element,
    });
  };

  const updateElement = (id: string, updates: Partial<Element>) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, ...updates } : el)),
    );
  };

  const updateElementStyle = (id: string, styleUpdates: Partial<ElementStyle>) => {
    setElements((prev) =>
      prev.map((el) => 
        el.id === id 
          ? { ...el, style: { ...el.style, ...styleUpdates } }
          : el
      ),
    );
  };

  const addElement = (type: Element["type"]) => {
    const newElement: Element = {
      id: `elem-${Date.now()}`,
      type,
      x: 100,
      y: 100,
      width: type === "qr" ? 150 : 300,
      height: type === "qr" ? 150 : 50,
      label: type === "text" ? "Text" : type === "certId" ? "CERT-0001" : "QR Code",
      source: type === "text" ? "column:name" : type === "certId" ? "pattern:CERT-{seq:4}" : "verifyLink",
      style: { ...defaultStyle },
    };
    setElements((prev) => [...prev, newElement]);
    setSelectedId(newElement.id);
  };

  const deleteElement = (id: string) => {
    setElements((prev) => prev.filter((el) => el.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 1000));
      alert("Design saved successfully!");
    } catch (err) {
      alert("Failed to save design");
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    alert("Download feature will be implemented with backend job generation");
  };

  const selectedElement = elements.find((el) => el.id === selectedId);

  return (
    <div className="flex h-screen">
      {/* Simple Navbar for Editor */}
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-card/80 backdrop-blur-xl">
        <div className="flex items-center justify-between px-6 py-3">
          <div className="flex items-center gap-6">
            <a href="/" className="flex items-center gap-2 text-base font-semibold tracking-tight">
              Certora
            </a>
            <nav className="flex items-center gap-1">
              <a href="/" className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                Home
              </a>
              <a href="/editor" className="rounded-lg px-3 py-1.5 text-xs font-semibold text-foreground">
                Editor
              </a>
              <a href="/jobs" className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
                Jobs
              </a>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving || !template}
              className="btn-primary text-xs"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              onClick={handleDownload}
              disabled={!template || elements.length === 0}
              className="btn-secondary text-xs"
            >
              Download
            </button>
          </div>
        </div>
      </header>

      {/* Main content with top padding for navbar */}
      <div className="flex flex-1 pt-[52px]">
        {/* Left Sidebar */}
        {leftSidebarOpen && (
          <aside className="w-72 shrink-0 space-y-4 overflow-y-auto border-r border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Upload</h2>
              <button
                onClick={() => setLeftSidebarOpen(false)}
                className="rounded p-1 text-muted-foreground hover:bg-muted"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            </div>

            {/* Template upload */}
            <div className="space-y-2">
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
                className="flex w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted p-4 transition-colors hover:border-primary hover:bg-muted/50 disabled:opacity-50"
              >
                <svg className="mb-1.5 h-6 w-6 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <span className="text-xs font-medium">
                  {uploading ? "Uploading..." : "Upload PDF"}
                </span>
                <span className="mt-0.5 text-[10px] text-muted-foreground">Max 2 MB</span>
              </button>
              
              {template && (
                <div className="rounded-lg bg-accent/10 p-2">
                  <p className="text-[10px] font-medium text-accent">Template uploaded</p>
                  <p className="mt-0.5 text-[10px] text-accent/70">
                    {Math.round(template.width)}×{Math.round(template.height)} pt
                  </p>
                </div>
              )}
              
              {error && (
                <div className="rounded-lg bg-destructive/10 p-2 text-[10px] text-destructive">
                  {error}
                </div>
              )}
            </div>

            {/* Data upload */}
            <div className="space-y-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Data</h3>
              <input
                ref={dataInputRef}
                type="file"
                accept=".csv,.xlsx"
                onChange={handleDataUpload}
                className="hidden"
              />
              <button
                onClick={() => dataInputRef.current?.click()}
                className="flex w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted p-4 transition-colors hover:border-primary hover:bg-muted/50"
              >
                <svg className="mb-1.5 h-6 w-6 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span className="text-xs font-medium">Upload CSV/Excel</span>
                <span className="mt-0.5 text-[10px] text-muted-foreground">Map columns</span>
              </button>
              {dataColumns.length > 0 && (
                <div className="rounded-lg bg-accent/10 p-2">
                  <p className="text-[10px] font-medium text-accent">Data uploaded</p>
                  <p className="mt-0.5 text-[10px] text-accent/70">
                    {dataColumns.length} columns
                  </p>
                </div>
              )}
            </div>

            {/* Element palette */}
            <div className="space-y-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Elements</h3>
              <button
                onClick={() => addElement("text")}
                disabled={!template}
                className="flex w-full items-center gap-2 rounded-lg border border-border bg-card p-2 text-left transition-colors hover:bg-muted disabled:opacity-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded bg-muted">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-medium">Text</p>
                  <p className="text-[10px] text-muted-foreground">Custom field</p>
                </div>
              </button>
              <button
                onClick={() => addElement("certId")}
                disabled={!template}
                className="flex w-full items-center gap-2 rounded-lg border border-border bg-card p-2 text-left transition-colors hover:bg-muted disabled:opacity-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded bg-muted">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-medium">Certificate ID</p>
                  <p className="text-[10px] text-muted-foreground">Unique ID</p>
                </div>
              </button>
              <button
                onClick={() => addElement("qr")}
                disabled={!template}
                className="flex w-full items-center gap-2 rounded-lg border border-border bg-card p-2 text-left transition-colors hover:bg-muted disabled:opacity-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded bg-muted">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v1m6 11h2m-6 11h2m-6-15h2m-6 11h2m-6-7h2m14-3h2m-2 6h2m-6-11h2m-6 15h2m-6-11h2m14-3h2" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-medium">QR Code</p>
                  <p className="text-[10px] text-muted-foreground">Verify link</p>
                </div>
              </button>
            </div>
          </aside>
        )}

        {/* Center: canvas */}
        <div className="flex-1 flex flex-col overflow-hidden bg-muted">
          <div className="flex items-center justify-between border-b border-border bg-card px-4 py-2">
            <div className="flex items-center gap-2">
              {!leftSidebarOpen && (
                <button
                  onClick={() => setLeftSidebarOpen(true)}
                  className="rounded p-1 text-muted-foreground hover:bg-muted"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              )}
              <h2 className="text-xs font-medium">Canvas</h2>
              {template ? (
                <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                  Template loaded
                </span>
              ) : (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                  No template
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button className="btn-secondary text-[10px] px-2.5 py-1">
                <svg className="mr-1 inline h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                </svg>
                Zoom In
              </button>
              <button className="btn-secondary text-[10px] px-2.5 py-1">
                <svg className="mr-1 inline h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7" />
                </svg>
                Zoom Out
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-auto p-6">
            {template ? (
              <div className="mx-auto" style={{ width: template.width, height: template.height }}>
                <Stage width={template.width} height={template.height}>
                  <Layer>
                    {pdfImage && (
                      <KonvaImage
                        image={pdfImage}
                        width={template.width}
                        height={template.height}
                        listening={false}
                      />
                    )}
                    {!pdfImage && (
                      <Rect width={template.width} height={template.height} fill="#ffffff" />
                    )}

                    {Array.from({ length: Math.floor(template.width / 50) }).map((_, i) => (
                      <Rect
                        key={"v-" + i}
                        x={(i + 1) * 50}
                        y={0}
                        width={1}
                        height={template.height}
                        fill="#f5f5f7"
                        listening={false}
                      />
                    ))}
                    {Array.from({ length: Math.floor(template.height / 50) }).map((_, i) => (
                      <Rect
                        key={"h-" + i}
                        x={0}
                        y={(i + 1) * 50}
                        width={template.width}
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
                            fill={isSelected ? "rgba(30, 58, 95, 0.1)" : "transparent"}
                            stroke={isSelected ? "#1E3A5F" : "#d2d2d7"}
                            strokeWidth={isSelected ? 2 : 1}
                            cornerRadius={4}
                          />

                          {element.type === "text" && (
                            <Text
                              x={12}
                              y={12}
                              text={element.label}
                              fontSize={element.style.fontSize}
                              fontFamily={element.style.fontFamily}
                              fontStyle={element.style.fontWeight}
                              fill={element.style.color}
                              align={element.style.align}
                              width={element.width - 24}
                            />
                          )}
                          {element.type === "certId" && (
                            <Text
                              x={12}
                              y={12}
                              text={element.label}
                              fontSize={element.style.fontSize}
                              fontFamily={element.style.fontFamily}
                              fill={element.style.color}
                              align={element.style.align}
                              width={element.width - 24}
                            />
                          )}
                          {element.type === "qr" && (
                            <>
                              <Rect
                                x={15}
                                y={15}
                                width={element.width - 30}
                                height={element.height - 30}
                                fill="#ffffff"
                                stroke="#d2d2d7"
                                strokeWidth={1}
                                cornerRadius={2}
                              />
                              {Array.from({ length: 5 }).map((_, row) =>
                                Array.from({ length: 5 }).map((_, col) => (
                                  <Rect
                                    key={"qr-" + row + "-" + col}
                                    x={20 + col * ((element.width - 40) / 5)}
                                    y={20 + row * ((element.height - 40) / 5)}
                                    width={(element.width - 40) / 6}
                                    height={(element.height - 40) / 6}
                                    fill={(row + col) % 2 === 0 ? "#1d1d1f" : "#ffffff"}
                                    cornerRadius={1}
                                  />
                                )),
                              )}
                            </>
                          )}

                          {isSelected && (
                            <>
                              <Circle
                                x={0}
                                y={0}
                                radius={4}
                                fill="#1E3A5F"
                                stroke="#ffffff"
                                strokeWidth={2}
                                onMouseDown={(e) => handleResizeStart(e, "tl", element)}
                              />
                              <Circle
                                x={element.width}
                                y={0}
                                radius={4}
                                fill="#1E3A5F"
                                stroke="#ffffff"
                                strokeWidth={2}
                                onMouseDown={(e) => handleResizeStart(e, "tr", element)}
                              />
                              <Circle
                                x={0}
                                y={element.height}
                                radius={4}
                                fill="#1E3A5F"
                                stroke="#ffffff"
                                strokeWidth={2}
                                onMouseDown={(e) => handleResizeStart(e, "bl", element)}
                              />
                              <Circle
                                x={element.width}
                                y={element.height}
                                radius={4}
                                fill="#1E3A5F"
                                stroke="#ffffff"
                                strokeWidth={2}
                                onMouseDown={(e) => handleResizeStart(e, "br", element)}
                              />
                            </>
                          )}
                        </Group>
                      );
                    })}
                  </Layer>
                </Stage>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center">
                <div className="text-center">
                  <svg className="mx-auto h-16 w-16 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <p className="mt-4 text-sm font-medium text-muted-foreground">Upload a PDF template to start</p>
                  <p className="mt-1 text-xs text-muted-foreground">Your certificate design will appear here</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar: Properties */}
        {rightSidebarOpen && selectedElement && (
          <aside className="w-72 shrink-0 overflow-y-auto border-l border-border bg-card p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Properties</h2>
              <button
                onClick={() => setRightSidebarOpen(false)}
                className="rounded p-1 text-muted-foreground hover:bg-muted"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              {/* Type */}
              <div>
                <label className="text-[10px] font-medium text-muted-foreground">Type</label>
                <p className="mt-0.5 text-xs font-medium capitalize">{selectedElement.type}</p>
              </div>

              {/* Content */}
              <div>
                <label className="text-[10px] font-medium text-muted-foreground">Content</label>
                <input
                  type="text"
                  value={selectedElement.label}
                  onChange={(e) => updateElement(selectedElement.id, { label: e.target.value })}
                  className="input mt-0.5 text-xs"
                />
              </div>

              {/* Source */}
              <div>
                <label className="text-[10px] font-medium text-muted-foreground">Source</label>
                {dataColumns.length > 0 ? (
                  <select
                    value={selectedElement.source}
                    onChange={(e) => updateElement(selectedElement.id, { source: e.target.value })}
                    className="input mt-0.5 text-xs"
                  >
                    <option value="">Select a column...</option>
                    {dataColumns.map((col) => (
                      <option key={col} value={`column:${col}`}>
                        {col}
                      </option>
                    ))}
                    <option value="pattern:CERT-{YYYY}-{seq:4}">Pattern: CERT-YYYY-seq</option>
                    <option value="verifyLink">Verification Link</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    value={selectedElement.source}
                    disabled
                    className="input mt-0.5 text-xs opacity-50 cursor-not-allowed"
                    placeholder="Upload data to map columns"
                  />
                )}
                {dataColumns.length === 0 && (
                  <p className="mt-0.5 text-[10px] text-muted-foreground">Upload CSV/Excel to enable mapping</p>
                )}
              </div>

              {/* Position */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-medium text-muted-foreground">X</label>
                  <input
                    type="number"
                    value={Math.round(selectedElement.x)}
                    onChange={(e) => updateElement(selectedElement.id, { x: Number(e.target.value) })}
                    className="input mt-0.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-medium text-muted-foreground">Y</label>
                  <input
                    type="number"
                    value={Math.round(selectedElement.y)}
                    onChange={(e) => updateElement(selectedElement.id, { y: Number(e.target.value) })}
                    className="input mt-0.5 text-xs"
                  />
                </div>
              </div>

              {/* Size */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-medium text-muted-foreground">Width</label>
                  <input
                    type="number"
                    value={Math.round(selectedElement.width)}
                    onChange={(e) => updateElement(selectedElement.id, { width: Number(e.target.value) })}
                    className="input mt-0.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-medium text-muted-foreground">Height</label>
                  <input
                    type="number"
                    value={Math.round(selectedElement.height)}
                    onChange={(e) => updateElement(selectedElement.id, { height: Number(e.target.value) })}
                    className="input mt-0.5 text-xs"
                  />
                </div>
              </div>

              {/* Font Family */}
              <div>
                <label className="text-[10px] font-medium text-muted-foreground">Font</label>
                <select
                  value={selectedElement.style.fontFamily}
                  onChange={(e) => updateElementStyle(selectedElement.id, { fontFamily: e.target.value })}
                  className="input mt-0.5 text-xs"
                >
                  {fonts.map((font) => (
                    <option key={font} value={font}>{font}</option>
                  ))}
                </select>
              </div>

              {/* Font Size */}
              <div>
                <label className="text-[10px] font-medium text-muted-foreground">Font Size</label>
                <input
                  type="number"
                  value={selectedElement.style.fontSize}
                  onChange={(e) => updateElementStyle(selectedElement.id, { fontSize: Number(e.target.value) })}
                  className="input mt-0.5 text-xs"
                  min="8"
                  max="200"
                />
              </div>

              {/* Font Weight */}
              <div>
                <label className="text-[10px] font-medium text-muted-foreground">Weight</label>
                <select
                  value={selectedElement.style.fontWeight}
                  onChange={(e) => updateElementStyle(selectedElement.id, { fontWeight: e.target.value })}
                  className="input mt-0.5 text-xs"
                >
                  <option value="normal">Normal</option>
                  <option value="bold">Bold</option>
                </select>
              </div>

              {/* Color */}
              <div>
                <label className="text-[10px] font-medium text-muted-foreground">Color</label>
                <div className="mt-0.5 flex gap-1.5">
                  <input
                    type="color"
                    value={selectedElement.style.color}
                    onChange={(e) => updateElementStyle(selectedElement.id, { color: e.target.value })}
                    className="h-8 w-8 cursor-pointer rounded border border-border"
                  />
                  <input
                    type="text"
                    value={selectedElement.style.color}
                    onChange={(e) => updateElementStyle(selectedElement.id, { color: e.target.value })}
                    className="input flex-1 text-xs"
                  />
                </div>
              </div>

              {/* Alignment */}
              <div>
                <label className="text-[10px] font-medium text-muted-foreground">Alignment</label>
                <div className="mt-0.5 flex gap-1.5">
                  {(["left", "center", "right"] as const).map((align) => (
                    <button
                      key={align}
                      onClick={() => updateElementStyle(selectedElement.id, { align })}
                      className={`flex-1 rounded border px-2 py-1.5 text-[10px] font-medium transition-colors ${
                        selectedElement.style.align === align
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-card text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {align.charAt(0).toUpperCase() + align.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Delete */}
              <button
                onClick={() => deleteElement(selectedElement.id)}
                className="btn-secondary w-full text-[10px]"
              >
                Delete Element
              </button>
            </div>
          </aside>
        )}

        {/* Right sidebar toggle when closed */}
        {!rightSidebarOpen && (
          <button
            onClick={() => setRightSidebarOpen(true)}
            className="fixed right-3 top-1/2 -translate-y-1/2 rounded border border-border bg-card p-1.5 text-muted-foreground shadow-sm hover:bg-muted"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
