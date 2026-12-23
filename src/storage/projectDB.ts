import { uid, type ProjectSummary, type SerializedCanvasCutFile } from '../types/document';

const DB_NAME = 'canvascut_db_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_SETTINGS = 'settings';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

interface StoredProjectRecord {
  id: string;
  summary: ProjectSummary;
  payload: SerializedCanvasCutFile;
}

export async function saveProjectToDB(payload: SerializedCanvasCutFile): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    const getReq = store.get(payload.doc.id);
    getReq.onsuccess = () => {
      const existing = getReq.result as StoredProjectRecord | undefined;
      const summary: ProjectSummary = {
        id: payload.doc.id,
        name: payload.doc.name,
        width: payload.doc.width,
        height: payload.doc.height,
        layerCount: payload.doc.layers.length,
        updatedAt: payload.doc.updatedAt,
        thumbnail: payload.thumbnail,
        pinned: existing?.summary.pinned ?? false,
        backgroundColor: payload.doc.backgroundColor,
      };
      const record: StoredProjectRecord = { id: payload.doc.id, summary, payload };
      store.put(record);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadProjectFromDB(id: string): Promise<SerializedCanvasCutFile | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(id);
    req.onsuccess = () => {
      const rec = req.result as StoredProjectRecord | undefined;
      resolve(rec ? rec.payload : null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function listProjectsFromDB(): Promise<ProjectSummary[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => {
      const records = (req.result as StoredProjectRecord[]) ?? [];
      resolve(
        records
          .map((r) => r.summary)
          .sort((a, b) => {
            const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
            return pinDiff !== 0 ? pinDiff : b.updatedAt - a.updatedAt;
          })
      );
    };
    req.onerror = () => reject(req.error);
  });
}

export async function renameProjectInDB(id: string, newName: string): Promise<ProjectSummary | null> {
  const trimmed = newName.trim();
  if (!trimmed) return null;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let updated: ProjectSummary | null = null;
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.get(id);
    req.onsuccess = () => {
      const rec = req.result as StoredProjectRecord | undefined;
      if (!rec) return;
      const now = Date.now();
      rec.summary = { ...rec.summary, name: trimmed, updatedAt: now };
      rec.payload = {
        ...rec.payload,
        doc: { ...rec.payload.doc, name: trimmed, updatedAt: now },
      };
      updated = rec.summary;
      store.put(rec);
    };
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error);
  });
}

export async function duplicateProjectInDB(id: string, suffix = '복사'): Promise<ProjectSummary | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let created: ProjectSummary | null = null;
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.get(id);
    req.onsuccess = () => {
      const rec = req.result as StoredProjectRecord | undefined;
      if (!rec) return;
      const now = Date.now();
      const newId = uid('doc');
      const newName = `${rec.summary.name} ${suffix}`.trim();
      const newPayload: SerializedCanvasCutFile = {
        ...rec.payload,
        doc: {
          ...rec.payload.doc,
          id: newId,
          name: newName,
          createdAt: now,
          updatedAt: now,
        },
      };
      const newSummary: ProjectSummary = {
        ...rec.summary,
        id: newId,
        name: newName,
        updatedAt: now,
        pinned: false,
      };
      created = newSummary;
      store.put({ id: newId, summary: newSummary, payload: newPayload });
    };
    tx.oncomplete = () => resolve(created);
    tx.onerror = () => reject(tx.error);
  });
}

export async function togglePinProjectInDB(id: string): Promise<boolean> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    let nextPinned = false;
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    const req = store.get(id);
    req.onsuccess = () => {
      const rec = req.result as StoredProjectRecord | undefined;
      if (!rec) return;
      nextPinned = !rec.summary.pinned;
      rec.summary = { ...rec.summary, pinned: nextPinned };
      store.put(rec);
    };
    tx.oncomplete = () => resolve(nextPinned);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteProjectFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteProjectsFromDB(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    const store = tx.objectStore(STORE_PROJECTS);
    for (const id of ids) store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveSetting<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSetting<T>(key: string): Promise<T | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const req = tx.objectStore(STORE_SETTINGS).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}
