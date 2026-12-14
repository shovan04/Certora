import type { DataSet, EditorElement, Template } from "./model";

const DB_NAME = "certora-editor";
const DB_VERSION = 1;
const STORE = "drafts";
const KEY = "current";

/** Everything needed to rebuild the editor after a reload. */
export interface EditorDraft {
  template: Template | null;
  templateName: string | null;
  designName: string;
  elements: EditorElement[];
  data: DataSet;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

/** Strips runtime-only fields (blob URLs) before the draft leaves the tab. */
function serialisableElements(elements: EditorElement[]): EditorElement[] {
  return elements.map((element) => {
    const { previewUrl: _previewUrl, ...rest } = element;
    return { ...rest, source: { ...element.source }, style: { ...element.style } };
  });
}

export async function saveEditorDraft(draft: EditorDraft): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(
      { ...draft, elements: serialisableElements(draft.elements), savedAt: Date.now() },
      KEY,
    );
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
  db.close();
}

export async function loadEditorDraft(): Promise<EditorDraft | null> {
  const db = await openDb();
  if (!db) return null;
  const draft = await new Promise<EditorDraft | null>((resolve) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(KEY);
    request.onsuccess = () => resolve((request.result as EditorDraft | undefined) ?? null);
    request.onerror = () => resolve(null);
  });
  db.close();
  return draft;
}

export async function clearEditorDraft(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
  db.close();
}
