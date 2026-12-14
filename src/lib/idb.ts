import { randomId } from "./utils";

export type StoredFile = { path: string; content: string; encoding: "utf8" | "base64" };

export type StoredProject = {
  id: string;
  name: string;
  files: StoredFile[];
  createdAt: number;
  updatedAt: number;
};

const DB_NAME = "gitshit-local";
const STORE = "projects";
const FALLBACK_KEY = "gitshit:projects";

function hasIndexedDb(): boolean {
  try {
    return typeof indexedDB !== "undefined";
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB unavailable"));
  });
}

function readFallback(): StoredProject[] {
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredProject[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallback(projects: StoredProject[]): void {
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(projects));
  } catch {
    /* quota exceeded — ignore */
  }
}

export async function listProjects(): Promise<StoredProject[]> {
  if (!hasIndexedDb()) return readFallback();
  try {
    const db = await openDb();
    const projects = await new Promise<StoredProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).getAll();
      request.onsuccess = () => resolve(request.result as StoredProject[]);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return projects.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return readFallback();
  }
}

export async function saveProject(project: StoredProject): Promise<void> {
  project.updatedAt = Date.now();
  if (!hasIndexedDb()) {
    const all = readFallback().filter((item) => item.id !== project.id);
    all.push(project);
    writeFallback(all);
    return;
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const all = readFallback().filter((item) => item.id !== project.id);
    all.push(project);
    writeFallback(all);
  }
}

export async function deleteProject(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    writeFallback(readFallback().filter((item) => item.id !== id));
    return;
  }
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    writeFallback(readFallback().filter((item) => item.id !== id));
  }
}

export function newProject(name: string): StoredProject {
  const now = Date.now();
  return { id: randomId("proj"), name, files: [], createdAt: now, updatedAt: now };
}

export function clearProjects(): Promise<void> {
  if (!hasIndexedDb()) {
    writeFallback([]);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.deleteDatabase(DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}
