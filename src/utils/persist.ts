/**
 * 本地持久化：IndexedDB
 *  - projects store：当前工程 JSON（自动存档）
 *  - assets store：素材二进制（Blob）
 */

const DB_NAME = 'galmovie';
const DB_VERSION = 1;
const STORE_PROJECT = 'project';
const STORE_ASSETS = 'assets';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECT)) db.createObjectStore(STORE_PROJECT);
      if (!db.objectStoreNames.contains(STORE_ASSETS)) db.createObjectStore(STORE_ASSETS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const CURRENT_PROJECT_KEY = 'current';

export async function saveProjectJson(json: string): Promise<void> {
  await tx(STORE_PROJECT, 'readwrite', (s) => s.put(json, CURRENT_PROJECT_KEY));
}

export async function loadProjectJson(): Promise<string | null> {
  try {
    const v = await tx<string | undefined>(STORE_PROJECT, 'readonly', (s) => s.get(CURRENT_PROJECT_KEY));
    return v ?? null;
  } catch {
    return null;
  }
}

export async function saveAssetBlob(id: string, blob: Blob): Promise<void> {
  await tx(STORE_ASSETS, 'readwrite', (s) => s.put(blob, id));
}

export async function loadAssetBlob(id: string): Promise<Blob | null> {
  try {
    const v = await tx<Blob | undefined>(STORE_ASSETS, 'readonly', (s) => s.get(id));
    return v ?? null;
  } catch {
    return null;
  }
}

export async function deleteAssetBlob(id: string): Promise<void> {
  await tx(STORE_ASSETS, 'readwrite', (s) => s.delete(id));
}

export async function clearAllAssets(): Promise<void> {
  await tx(STORE_ASSETS, 'readwrite', (s) => s.clear());
}

export async function listAssetIds(): Promise<string[]> {
  const keys = await tx<IDBValidKey[]>(STORE_ASSETS, 'readonly', (s) => s.getAllKeys());
  return keys.map(String);
}
