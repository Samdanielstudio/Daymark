/** IndexedDB persistence. One object store per table; only changed records are written. */
import { emptyData, TABLES, type Data } from './types';
import { profileDbName } from './profiles';

const VERSION = 3; // bump and add an upgrade step below; never drop existing stores
let handle: IDBDatabase | null = null;
let currentName = '';

const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = (t: IDBTransaction) => new Promise<void>((ok, no) => {
  t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
});

export async function openDb(name: string = profileDbName()) {
  if (handle && currentName === name) return;
  if (handle) { handle.close(); handle = null; }
  currentName = name;
  const r = indexedDB.open(name, VERSION);
  r.onupgradeneeded = () => {
    const db = r.result;
    for (const t of [...TABLES, 'meta', 'snapshots']) if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: 'id' });
  };
  handle = await req(r);
  handle.onversionchange = () => { handle?.close(); location.reload(); };
}

export async function readAll(): Promise<{ data: Data; initialised: boolean }> {
  const t = handle!.transaction([...TABLES, 'meta']);
  const data = emptyData() as any;
  const [meta, ...rows] = await Promise.all([req(t.objectStore('meta').get('app')), ...TABLES.map(n => req(t.objectStore(n).getAll()))]);
  TABLES.forEach((n, i) => (data[n] = rows[i]));
  return { data, initialised: !!meta };
}

export async function writeDiff(prev: Data, next: Data, schemaVersion: number) {
  const changed = TABLES.filter(n => prev[n] !== next[n]);
  const t = handle!.transaction([...changed, 'meta'], 'readwrite');
  for (const n of changed) {
    const store = t.objectStore(n);
    const before = new Map<string, unknown>((prev[n] as any[]).map(x => [x.id, x]));
    for (const x of next[n] as any[]) { if (before.get(x.id) !== x) store.put(x); before.delete(x.id); }
    for (const id of before.keys()) store.delete(id);
  }
  t.objectStore('meta').put({ id: 'app', schemaVersion, savedAt: new Date().toISOString() });
  await done(t);
}

export interface Snapshot { id: string; label: string; at: string; data: Data }
export async function saveSnapshot(s: Snapshot, keep = 5) {
  const t = handle!.transaction('snapshots', 'readwrite');
  const store = t.objectStore('snapshots');
  store.put(s);
  const all = (await req(store.getAll())) as Snapshot[];
  all.sort((a, b) => b.at.localeCompare(a.at)).slice(keep).forEach(x => store.delete(x.id));
  await done(t);
}
export const listSnapshots = async () => handle
  ? ((await req(handle.transaction('snapshots').objectStore('snapshots').getAll())) as Snapshot[]).sort((a, b) => b.at.localeCompare(a.at))
  : [];
