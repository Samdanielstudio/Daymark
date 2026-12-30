/** Optional Supabase auto-save & multi-device sync via PostgREST. */
import { useSyncExternalStore } from 'react';
import { parseBackup, restore, snapshot } from './backup';
import { getSettings, setSettings } from './settings';
import { SCHEMA_VERSION, type Data } from './types';

export interface CloudStatus {
  syncing: boolean;
  error: string;
}

let cloudStatus: CloudStatus = { syncing: false, error: '' };
const listeners = new Set<() => void>();
const emit = (p: Partial<CloudStatus>) => {
  cloudStatus = { ...cloudStatus, ...p };
  listeners.forEach(f => f());
};

export const getCloudStatus = () => cloudStatus;
export const subscribeCloud = (f: () => void) => {
  listeners.add(f);
  return () => { listeners.delete(f); };
};
export const useCloudStatus = () => useSyncExternalStore(subscribeCloud, getCloudStatus);

export function isCloudConfigured() {
  const s = getSettings();
  return !!(s.supabaseUrl?.trim() && s.supabaseKey?.trim() && s.syncKey?.trim());
}

const headers = () => {
  const s = getSettings();
  const key = s.supabaseKey.trim();
  return {
    'Content-Type': 'application/json',
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
};

const baseUrl = () => getSettings().supabaseUrl.trim().replace(/\/+$/, '');

export async function pushToCloud(data: Data): Promise<boolean> {
  if (!isCloudConfigured()) return false;
  const s = getSettings();
  emit({ syncing: true, error: '' });
  try {
    const now = new Date().toISOString();
    const res = await fetch(`${baseUrl()}/rest/v1/daymark_sync?on_conflict=sync_key`, {
      method: 'POST',
      headers: { ...headers(), Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        sync_key: s.syncKey.trim(),
        data,
        settings: {
          currency: s.currency,
          profileName: s.profileName,
          dashboardWidgets: s.dashboardWidgets,
          maintThresholds: s.maintThresholds,
        },
        updated_at: now,
      }),
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg || `HTTP ${res.status}`);
    }
    setSettings({ lastCloudSync: now });
    emit({ syncing: false, error: '' });
    return true;
  } catch (e: any) {
    emit({ syncing: false, error: e?.message || 'Cloud save failed' });
    return false;
  }
}

export async function pullFromCloud(force = false): Promise<'pulled' | 'empty' | 'current' | 'error'> {
  if (!isCloudConfigured()) return 'empty';
  const s = getSettings();
  emit({ syncing: true, error: '' });
  try {
    const q = encodeURIComponent(s.syncKey.trim());
    const res = await fetch(`${baseUrl()}/rest/v1/daymark_sync?sync_key=eq.${q}&select=data,settings,updated_at`, {
      headers: headers(),
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg || `HTTP ${res.status}`);
    }
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) {
      emit({ syncing: false, error: '' });
      return 'empty';
    }
    const row = rows[0];
    if (!force && s.lastCloudSync && row.updated_at && row.updated_at <= s.lastCloudSync) {
      emit({ syncing: false, error: '' });
      return 'current';
    }
    const remoteData = row.data && typeof row.data === 'object'
      ? { serviceEvents: [], componentRecords: [], odometerLogs: [], pucCerts: [], debts: [], repayments: [], ...row.data }
      : row.data;
    const parsed = parseBackup(JSON.stringify({ app: 'life-os', schemaVersion: SCHEMA_VERSION, settings: row.settings || {}, data: remoteData }));
    await snapshot('Before cloud sync');
    await restore(parsed.data, 'replace');
    const patch: Record<string, any> = { lastCloudSync: row.updated_at || new Date().toISOString() };
    if (typeof parsed.settings?.currency === 'string' && /^[A-Z]{3}$/.test(parsed.settings.currency)) patch.currency = parsed.settings.currency;
    if (typeof parsed.settings?.profileName === 'string' && parsed.settings.profileName.trim()) patch.profileName = parsed.settings.profileName.trim();
    if (Array.isArray(parsed.settings?.dashboardWidgets)) patch.dashboardWidgets = parsed.settings.dashboardWidgets;
    if (parsed.settings?.maintThresholds && typeof parsed.settings.maintThresholds === 'object') patch.maintThresholds = parsed.settings.maintThresholds;
    setSettings(patch);
    emit({ syncing: false, error: '' });
    return 'pulled';
  } catch (e: any) {
    emit({ syncing: false, error: e?.message || 'Cloud sync failed' });
    return 'error';
  }
}

let timer: any = null;
export function scheduleCloudPush(getDataFn: () => Data) {
  if (!isCloudConfigured()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    pushToCloud(getDataFn());
  }, 1500);
}
