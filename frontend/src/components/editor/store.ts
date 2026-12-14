import { create } from "zustand";
import { apiUrl } from "../../lib/api-base";
import type { ElementType } from "@certora/shared";
import {
  EMPTY_DATA,
  MAX_ZOOM,
  MIN_ZOOM,
  clamp,
  createElement,
  type DataSet,
  type EditorElement,
  type EditorStyle,
  type Template,
  uniqueName,
} from "./model";

interface Toast {
  message: string;
  tone: "info" | "success" | "error";
}

interface Snapshot {
  elements: EditorElement[];
  selectedId: string | null;
}

interface EditorState {
  template: Template | null;
  templateName: string | null;
  elements: EditorElement[];
  selectedId: string | null;
  designName: string;
  data: DataSet;
  zoom: number;
  pan: { x: number; y: number };
  autoFit: boolean;
  leftOpen: boolean;
  activeTab: "insert" | "data";
  uploadingTemplate: boolean;
  uploadingData: boolean;
  uploadingImage: boolean;
  saving: boolean;
  generating: boolean;
  templateError: string | null;
  dataError: string | null;
  /** Last batch-start failure, shown as a persistent banner (e.g. bad row data). */
  batchError: string | null;
  toast: Toast | null;
  guides: { x: number | null; y: number | null };
  past: Snapshot[];
  future: Snapshot[];
  setTemplate: (template: Template, name: string) => void;
  setDesignName: (name: string) => void;
  setLeftOpen: (open: boolean) => void;
  setActiveTab: (tab: "insert" | "data") => void;
  selectElement: (id: string | null) => void;
  addElement: (type: ElementType, point?: { x: number; y: number }) => void;
  updateElement: (id: string, patch: Partial<EditorElement>) => void;
  updateStyle: (id: string, patch: Partial<EditorStyle>) => void;
  deleteElement: (id: string) => void;
  moveLayer: (id: string, direction: "up" | "down") => void;
  reorderElement: (id: string, toIndex: number) => void;
  toggleLocked: (id: string) => void;
  toggleHidden: (id: string) => void;
  renameElement: (id: string, name: string) => void;
  beginHistory: () => void;
  undo: () => void;
  redo: () => void;
  setView: (zoom: number, pan: { x: number; y: number }, autoFit?: boolean) => void;
  requestFit: () => void;
  setGuides: (guides: { x: number | null; y: number | null }) => void;
  setPreviewRow: (index: number) => void;
  uploadTemplate: (file: File) => Promise<void>;
  uploadData: (file: File) => Promise<void>;
  uploadImage: (id: string, file: File) => Promise<void>;
  saveDesign: () => Promise<void>;
  clearBatchError: () => void;
  /** Rebuilds the editor from an IndexedDB draft after a reload. */
  hydrateFromDraft: (draft: {
    template: Template | null;
    templateName: string | null;
    designName: string;
    elements: EditorElement[];
    data: DataSet;
  }) => void;
  /** Creates the job, which starts rendering server-side. Returns false on error. */
  startBatch: () => Promise<boolean>;
  notify: (message: string, tone?: Toast["tone"]) => void;
  clearToast: () => void;
}

function cloneElements(elements: EditorElement[]): EditorElement[] {
  return elements.map((element) => ({
    ...element,
    source: { ...element.source },
    style: { ...element.style },
  }));
}

function snapshot(state: EditorState): Snapshot {
  return { elements: cloneElements(state.elements), selectedId: state.selectedId };
}

function history(state: EditorState): Pick<EditorState, "past" | "future"> {
  return {
    past: [...state.past.slice(-49), snapshot(state)],
    future: [],
  };
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { message?: string };
}

async function readEnvelope<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!body) {
    // The dev proxy returns an HTML error page when the Worker is down, which
    // used to surface as "unreadable response". Name the real problem instead.
    if (response.status === 502 || response.status === 504) {
      throw new Error("The API is unreachable. Is the backend (wrangler dev) running?");
    }
    throw new Error(`The server returned ${response.status} ${response.statusText}.`.trim());
  }
  if (!body.success || body.data === undefined) {
    throw new Error(body.error?.message ?? "The request failed.");
  }
  return body.data;
}

function cleanRows(rows: Record<string, unknown>[], columns: string[]): Record<string, string>[] {
  return rows.slice(0, 2000).map((row) => {
    const clean: Record<string, string> = {};
    for (const column of columns) {
      const value = row[column];
      clean[column] = value === null || value === undefined ? "" : String(value);
    }
    return clean;
  });
}

export const useEditorStore = create<EditorState>((set, get) => ({
  template: null,
  templateName: null,
  elements: [],
  selectedId: null,
  designName: "Untitled design",
  data: { ...EMPTY_DATA, rows: [] },
  zoom: 1,
  pan: { x: 0, y: 0 },
  autoFit: true,
  leftOpen: true,
  activeTab: "insert",
  uploadingTemplate: false,
  uploadingData: false,
  uploadingImage: false,
  saving: false,
  generating: false,
  templateError: null,
  dataError: null,
  batchError: null,
  toast: null,
  guides: { x: null, y: null },
  past: [],
  future: [],

  setTemplate: (template, name) =>
    set({
      template,
      templateName: name,
      elements: [],
      selectedId: null,
      past: [],
      future: [],
      autoFit: true,
      templateError: null,
    }),

  setDesignName: (designName) => set({ designName }),
  setLeftOpen: (leftOpen) => set({ leftOpen }),
  setActiveTab: (activeTab) => set({ activeTab }),
  selectElement: (selectedId) => set({ selectedId }),

  addElement: (type, point) => {
    const state = get();
    if (!state.template) {
      state.notify("Upload a PDF first", "error");
      return;
    }
    const element = createElement(
      type,
      state.template.width,
      state.template.height,
      state.elements.length,
      state.data.columns,
    );
    element.name = uniqueName(element.name, state.elements);
    if (point) {
      element.x = Math.round(
        clamp(point.x, 0, state.template.width - element.width),
      );
      element.y = Math.round(
        clamp(point.y, 0, state.template.height - element.height),
      );
    }
    set((current) => ({
      ...history(current),
      elements: [...current.elements, element],
      selectedId: element.id,
    }));
  },

  updateElement: (id, patch) =>
    set((state) => ({
      elements: state.elements.map((element) =>
        element.id === id ? { ...element, ...patch } : element,
      ),
    })),

  updateStyle: (id, patch) =>
    set((state) => ({
      elements: state.elements.map((element) =>
        element.id === id
          ? { ...element, style: { ...element.style, ...patch } }
          : element,
      ),
    })),

  deleteElement: (id) =>
    set((state) => ({
      ...history(state),
      elements: state.elements.filter((element) => element.id !== id),
      selectedId: state.selectedId === id ? null : state.selectedId,
    })),

  moveLayer: (id, direction) =>
    set((state) => {
      const index = state.elements.findIndex((element) => element.id === id);
      const target = direction === "up" ? index + 1 : index - 1;
      if (index === -1 || target < 0 || target >= state.elements.length) {
        return {};
      }
      const elements = [...state.elements];
      const [element] = elements.splice(index, 1);
      if (!element) return {};
      elements.splice(target, 0, element);
      return { ...history(state), elements };
    }),

  reorderElement: (id, toIndex) =>
    set((state) => {
      const index = state.elements.findIndex((element) => element.id === id);
      const target = clamp(Math.round(toIndex), 0, state.elements.length - 1);
      if (index === -1 || index === target) return {};
      const elements = [...state.elements];
      const [element] = elements.splice(index, 1);
      if (!element) return {};
      elements.splice(target, 0, element);
      return { ...history(state), elements };
    }),

  toggleLocked: (id) =>
    set((state) => ({
      ...history(state),
      elements: state.elements.map((element) =>
        element.id === id ? { ...element, locked: !element.locked } : element,
      ),
    })),

  toggleHidden: (id) =>
    set((state) => ({
      ...history(state),
      elements: state.elements.map((element) =>
        element.id === id ? { ...element, hidden: !element.hidden } : element,
      ),
    })),

  renameElement: (id, name) =>
    set((state) => ({
      ...history(state),
      elements: state.elements.map((element) =>
        element.id === id ? { ...element, name } : element,
      ),
    })),

  beginHistory: () => set((state) => history(state)),

  undo: () =>
    set((state) => {
      const previous = state.past[state.past.length - 1];
      if (!previous) return {};
      return {
        past: state.past.slice(0, -1),
        future: [snapshot(state), ...state.future].slice(0, 50),
        elements: previous.elements,
        selectedId: previous.selectedId,
        guides: { x: null, y: null },
      };
    }),

  redo: () =>
    set((state) => {
      const next = state.future[0];
      if (!next) return {};
      return {
        past: [...state.past, snapshot(state)].slice(-50),
        future: state.future.slice(1),
        elements: next.elements,
        selectedId: next.selectedId,
        guides: { x: null, y: null },
      };
    }),

  setView: (zoom, pan, autoFit = false) =>
    set({
      zoom: clamp(zoom, MIN_ZOOM, MAX_ZOOM),
      pan,
      autoFit,
    }),

  requestFit: () => set({ autoFit: true }),
  setGuides: (guides) => set({ guides }),

  setPreviewRow: (index) =>
    set((state) => {
      if (state.data.rows.length === 0) return {};
      return {
        data: {
          ...state.data,
          rowIndex: clamp(index, 0, state.data.rows.length - 1),
        },
      };
    }),

  uploadTemplate: async (file) => {
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      set({ templateError: "Choose a PDF file." });
      get().notify("Choose a PDF file.", "error");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      set({ templateError: "PDF must be 2 MB or smaller." });
      get().notify("PDF must be 2 MB or smaller.", "error");
      return;
    }

    set({ uploadingTemplate: true, templateError: null });
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("page", "0");
      const response = await fetch(apiUrl("/api/templates"), {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      const template = await readEnvelope<Template>(response);
      get().setTemplate(template, file.name);
      if (get().designName === "Untitled design") {
        set({ designName: file.name.replace(/\.pdf$/i, "") });
      }
      get().notify("Template uploaded", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to upload template";
      set({ templateError: message });
      get().notify(message, "error");
    } finally {
      set({ uploadingTemplate: false });
    }
  },

  uploadData: async (file) => {
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (extension !== "csv" && extension !== "xlsx" && extension !== "xls") {
      set({ dataError: "Choose a .csv or .xlsx file." });
      get().notify("Choose a .csv or .xlsx file.", "error");
      return;
    }

    set({ uploadingData: true, dataError: null });
    try {
      let columns: string[] = [];
      let rows: Record<string, unknown>[] = [];

      if (extension === "csv") {
        const { default: Papa } = await import("papaparse");
        const text = await file.text();
        const parsed = Papa.parse<Record<string, unknown>>(text, {
          header: true,
          skipEmptyLines: "greedy",
          transformHeader: (header) => header.trim(),
        });
        if (parsed.errors.length > 0 && parsed.data.length === 0) {
          throw new Error(parsed.errors[0]?.message ?? "Could not read CSV.");
        }
        columns = (parsed.meta.fields ?? []).filter(Boolean);
        rows = parsed.data;
      } else {
        const XLSX = await import("xlsx");
        const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
        if (!sheet) throw new Error("The workbook has no sheets.");
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          blankrows: false,
          defval: "",
        });
        const headerRow = matrix[0] ?? [];
        columns = headerRow.map((value, index) => {
          const label = String(value ?? "").trim();
          return label || `Column ${index + 1}`;
        });
        rows = matrix.slice(1).map((row) => {
          const record: Record<string, unknown> = {};
          columns.forEach((column, index) => {
            record[column] = row[index] ?? "";
          });
          return record;
        });
      }

      columns = Array.from(new Set(columns.filter(Boolean)));
      if (columns.length === 0) throw new Error("No columns found in that file.");
      if (rows.length === 0) throw new Error("No data rows found in that file.");

      const truncated = rows.length > 2000;
      const clean = cleanRows(rows, columns);
      set({
        data: {
          columns,
          rows: clean,
          fileName: file.name,
          rowIndex: 0,
        },
        dataError: null,
      });
      get().notify(
        truncated ? "Loaded first 2,000 rows" : `Loaded ${clean.length} rows`,
        "success",
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to read data";
      set({ dataError: message });
      get().notify(message, "error");
    } finally {
      set({ uploadingData: false });
    }
  },

  uploadImage: async (id, file) => {
    if (!file.type.startsWith("image/")) {
      get().notify("Choose an image file.", "error");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    get().updateElement(id, { previewUrl });
    set({ uploadingImage: true });
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kind", "image");
      const response = await fetch(apiUrl("/api/assets"), {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      const asset = await readEnvelope<{ id: string }>(response);
      get().updateElement(id, { assetId: asset.id });
      get().notify("Image added", "success");
    } catch {
      get().notify("Image added locally; upload failed.", "error");
    } finally {
      set({ uploadingImage: false });
    }
  },

  saveDesign: async () => {
    await get().startBatch();
  },

  hydrateFromDraft: (draft) => {
    set({
      template: draft.template,
      templateName: draft.templateName,
      designName: draft.designName || "Untitled design",
      elements: Array.isArray(draft.elements) ? draft.elements : [],
      data: draft.data ?? { ...EMPTY_DATA, rows: [] },
      selectedId: null,
      past: [],
      future: [],
      templateError: null,
      dataError: null,
    });
  },

  startBatch: async () => {
    const state = get();
    if (!state.template) {
      state.notify("Upload a PDF first.", "error");
      return false;
    }
    if (state.elements.length === 0) {
      state.notify("Add at least one element first.", "error");
      return false;
    }
    if (state.data.rows.length === 0) {
      state.notify("Upload your spreadsheet before generating.", "error");
      return false;
    }

    set({ generating: true, saving: true, batchError: null });
    try {
      const payload = {
        templateId: state.template.id,
        designName: state.designName,
        elements: state.elements,
        rows: state.data.rows,
      };
      const response = await fetch(apiUrl("/api/jobs"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json().catch(() => null)) as
        | {
            success: boolean;
            data?: { id: string; total: number };
            error?: {
              message?: string;
              details?: {
                issues?: Array<{
                  row?: number;
                  column?: string;
                  characters?: string[];
                  message?: string;
                }>;
              };
            };
          }
        | null;
      if (!response.ok || !body?.success) {
        let message = body?.error?.message ?? "Could not start the batch";
        const issue = body?.error?.details?.issues?.[0];
        if (issue && typeof issue.row === "number" && issue.column) {
          const characters = Array.isArray(issue.characters)
            ? issue.characters.map((char) => '"' + char + '"').join(", ")
            : "";
          message =
            "Row " +
            issue.row +
            ', column "' +
            issue.column +
            '"' +
            (characters ? " contains unsupported characters: " + characters : "") +
            ". Only Latin, Bengali and Devanagari text is supported.";
        }
        set({ batchError: message });
        throw new Error(message);
      }
      state.notify("Batch started: " + (body.data?.total ?? state.data.rows.length) + " certificates", "success");
      return true;
    } catch (error) {
      state.notify(error instanceof Error ? error.message : "Could not start the batch", "error");
      return false;
    } finally {
      set({ generating: false, saving: false });
    }
  },

  notify: (message, tone = "info") => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: { message, tone } });
    toastTimer = setTimeout(() => set({ toast: null }), 2800);
  },

  clearToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },

  clearBatchError: () => set({ batchError: null }),
}));