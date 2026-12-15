/** Videos, kept as blobs in this browser's IndexedDB. */
const open = new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open("swimforge-files", 1); r.onupgradeneeded = () => r.result.createObjectStore("f"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
open.catch(() => {});
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) { const t = (await open).transaction("f", mode), r = f(t.objectStore("f")); return new Promise<T>((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? r.error); }); }
const urls = new Map<string, string>();
export const files = {
  put: (k: string, b: Blob) => run("readwrite", (s) => s.put(b, k)), get: (k: string) => run<Blob | undefined>("readonly", (s) => s.get(k)), keys: () => run("readonly", (s) => s.getAllKeys()) as Promise<string[]>, clear: () => run("readwrite", (s) => s.clear()),
  async remove(k: string) { const u = urls.get(k); if (u) { URL.revokeObjectURL(u); urls.delete(k); } await run("readwrite", (s) => s.delete(k)); },
  async url(k: string) { let u = urls.get(k); if (!u) { const b = await files.get(k); if (!b) return ""; urls.set(k, (u = URL.createObjectURL(b))); } return u; },
};
