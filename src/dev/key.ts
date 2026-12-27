// 개발자 열쇠. 공개 열쇠만 게임에 들어 있고, 비밀 열쇠 파일은 내 컴퓨터에만 있다.
import pub from '../../data/dev-public-key.json';
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' }, te = new TextEncoder();
const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))), un = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const pubKey = 'x' in pub ? crypto.subtle.importKey('jwk', { ...(pub as JsonWebKey), key_ops: ['verify'] }, ALG, false, ['verify']).catch(() => null) : Promise.resolve(null);
export const hasPublicKey = 'x' in pub;
export async function verify(text: string, sig: string) { const k = await pubKey; if (!k) return false; try { return await crypto.subtle.verify(SIG, k, un(sig), te.encode(text)); } catch { return false; } }
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('rpjj-dev', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const signer = (k: CryptoKey) => async (t: string) => b64(await crypto.subtle.sign(SIG, k, te.encode(t)));
async function works(k: CryptoKey) { const s = signer(k), t = 'check' + Math.random(); return (await verify(t, await s(t))) ? s : null; }
/** 이 브라우저에 기억해 둔 열쇠. 꺼내 볼 수 없는 형태로 저장된다 */
export async function remembered() { try { const d = await db(), k = await new Promise<CryptoKey | undefined>(ok => { const r = d.transaction('k').objectStore('k').get('key'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined); }); return k ? await works(k) : null; } catch { return null; } }
export async function useKeyFile(f: File) { const j = JSON.parse(await f.text()), k = await crypto.subtle.importKey('jwk', { ...j, key_ops: ['sign'] }, ALG, false, ['sign']), s = await works(k); if (!s) return null; const d = await db(); d.transaction('k', 'readwrite').objectStore('k').put(k, 'key'); return s; }
export async function forgetKey() { const d = await db(); d.transaction('k', 'readwrite').objectStore('k').delete('key'); }
