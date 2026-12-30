/** Central state: one immutable Data object, persisted after every change. */
import { useSyncExternalStore } from 'react';
import { isCloudConfigured, pullFromCloud, pushToCloud, scheduleCloudPush } from './cloud';
import { openDb, readAll, writeDiff } from './db';
import { ensureDefaultRoutines, ensureSmartCategories, seedData } from './defaults';
import { missingItems } from './engine';
import { emptyData, SCHEMA_VERSION, type Data, type Table } from './types';
import { setActiveProfile } from './profiles';
import { reloadSettingsForProfile } from './settings';
import { consolidateVehicleData } from './vehicleConsolidate';

export interface State { data: Data; ready: boolean; persistent: boolean; error: string }
let state: State = { data: emptyData(), ready: false, persistent: true, error: '' };
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach(f => f()); };
let queue: Promise<unknown> = Promise.resolve();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('life-os') : null;

export const getData = () => state.data;
export const useStore = () => useSyncExternalStore((f: () => void) => { listeners.add(f); return () => listeners.delete(f); }, () => state);

function persist(prev: Data, next: Data, syncCloud = true) {
  if (!state.persistent) return;
  queue = queue.then(() => writeDiff(prev, next, SCHEMA_VERSION))
    .then(() => {
      channel?.postMessage('changed');
      if (state.error) set({ error: '' });
      if (syncCloud) scheduleCloudPush(getData);
    })
    .catch(e => set({ error: `Your last change could not be saved (${e?.name || 'storage error'}). Export a backup now.` }));
}
/** Resolves when every queued write has reached the database. */
export const flushed = () => queue;

export function update(fn: (d: Data) => Data) {
  const prev = state.data;
  let next = fn(prev);
  if (next === prev) return;
  if (next.series !== prev.series) {
    const extra = missingItems(next);
    if (extra.length) next = { ...next, items: [...next.items, ...extra] };
  }
  set({ data: next });
  persist(prev, next);
}

export const put = <K extends Table>(d: Data, table: K, ...records: Data[K][number][]): Data => {
  const map = new Map<string, any>((d[table] as any[]).map(x => [x.id, x]));
  for (const r of records) map.set(r.id, r);
  return { ...d, [table]: [...map.values()] };
};
export const remove = <K extends Table>(d: Data, table: K, match: (x: Data[K][number]) => boolean): Data => {
  const rows = d[table] as Data[K][number][];
  const kept = rows.filter(x => !match(x));
  return kept.length === rows.length ? d : { ...d, [table]: kept };
};

export const generate = () => {
  const prev = state.data;
  const extra = missingItems(prev);
  if (!extra.length) return;
  const next = { ...prev, items: [...prev.items, ...extra] };
  set({ data: next });
  persist(prev, next, false);
};

/** Switch to another profile's isolated IndexedDB, settings, and Supabase sync key without a full reload. */
export async function switchProfile(profileId: string) {
  await flushed();
  setActiveProfile(profileId);
  reloadSettingsForProfile();
  set({ data: emptyData(), ready: false, error: '' });
  try {
    await openDb();
    const { data, initialised } = await readAll();
    if (initialised) {
      const consolidated = ensureDefaultRoutines(ensureSmartCategories(consolidateVehicleData(data)));
      set({ data: consolidated, ready: true });
      if (consolidated !== data) persist(data, consolidated, false);
    } else {
      const fresh = seedData();
      set({ data: fresh, ready: true });
      persist(emptyData(), fresh, false);
    }
  } catch {
    set({ data: seedData(), ready: true, persistent: false });
  }
  generate();
  if (isCloudConfigured()) pullFromCloud().catch(() => {});
}

export async function init() {
  try {
    await openDb();
    const { data, initialised } = await readAll();
    if (initialised) {
      const consolidated = ensureDefaultRoutines(ensureSmartCategories(consolidateVehicleData(data)));
      set({ data: consolidated, ready: true });
      if (consolidated !== data) persist(data, consolidated, false);
    } else {
      set({ data: seedData(), ready: true });
      persist(emptyData(), state.data, false);
    }
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    set({ data: seedData(), ready: true, persistent: false });
  }
  generate();
  if (isCloudConfigured()) pullFromCloud().catch(() => {});
  channel?.addEventListener('message', () => {
    queue = queue.then(async () => set({ data: (await readAll()).data })).catch(() => {});
  });
  window.addEventListener('online', () => { if (isCloudConfigured()) pushToCloud(getData()); });
  // a tab left open past midnight still gets the new day's occurrences
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      generate(); set({});
      if (isCloudConfigured()) pullFromCloud().catch(() => {});
    }
  });
}
