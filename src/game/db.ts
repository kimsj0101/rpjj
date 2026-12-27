// 브라우저 안의 저장 창고(IndexedDB). 쓸 수 없는 브라우저에서는 창을 닫을 때까지만 기억한다.
const mem = new Map<string, unknown>(); let dead = false; export const storageDead = () => dead;
let open_: Promise<IDBDatabase | null> | null = null;
const db = () => (open_ ??= new Promise(ok => { try { const r = indexedDB.open('rpjj', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => { dead = true; ok(null); }; } catch { dead = true; ok(null); } }));
export async function get<T>(k: string): Promise<T | undefined> { const d = await db(); if (!d) return mem.get(k) as T; return new Promise(ok => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result as T); r.onerror = () => ok(undefined); }); }
export async function put(k: string, v: unknown): Promise<boolean> { const d = await db(); if (!d) { mem.set(k, structuredClone(v)); return true; } return new Promise(ok => { try { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(true); t.onerror = t.onabort = () => ok(false); } catch { ok(false); } }); }
export async function del(k: string) { const d = await db(); mem.delete(k); if (d) await new Promise<void>(ok => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = t.onerror = () => ok(); }); }
