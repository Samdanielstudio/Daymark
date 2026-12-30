/** Lightweight preferences live in localStorage. */
import { useSyncExternalStore } from 'react';
import { getActiveProfile, profileSettingsKey } from './profiles';
export interface MaintThresholds {
  upcomingKm: number;
  upcomingDays: number;
  dueSoonKm: number;
  dueSoonDays: number;
  forecastDays: number;
}
export const DEFAULT_MAINT_THRESHOLDS: MaintThresholds = {
  upcomingKm: 500,
  upcomingDays: 30,
  dueSoonKm: 100,
  dueSoonDays: 7,
  forecastDays: 60,
};
export interface Settings {
  currency: string; notify: boolean; lastBackup: string; profileName: string;
  supabaseUrl: string; supabaseKey: string; syncKey: string; lastCloudSync: string;
  maintThresholds?: MaintThresholds;
  dashboardWidgets?: any[];
}
const read = <T>(k: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') as T; } catch { return fallback; } };
export const writeLocal = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } };
export const readLocal = read;

const loadForActiveProfile = (): Settings => {
  const p = getActiveProfile();
  const key = profileSettingsKey(p.id);
  const saved = read<Partial<Settings>>(key, {});
  return {
    currency: 'INR', notify: false, lastBackup: '', profileName: p.displayName,
    supabaseUrl: 'https://xxiocrpbcsftmfccoaca.supabase.co',
    supabaseKey: 'sb_publishable_NZbqZRKSDaqh7IKG0DSi3w_o1ssTXP5',
    syncKey: p.syncKey,
    lastCloudSync: '',
    ...saved,
  };
};

let settings: Settings = loadForActiveProfile();
export const reloadSettingsForProfile = () => {
  settings = loadForActiveProfile();
  listeners.forEach(f => f());
};
export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'DM';
  return parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
};
const listeners = new Set<() => void>();
export const getSettings = () => settings;
export function setSettings(p: Partial<Settings>) { settings = { ...settings, ...p }; writeLocal(profileSettingsKey(), settings); listeners.forEach(f => f()); }
export const useSettings = () => useSyncExternalStore((f: () => void) => { listeners.add(f); return () => listeners.delete(f); }, () => settings);
export const money = (n: number) => {
  const c = settings.currency;
  return new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en', { style: 'currency', currency: c, maximumFractionDigits: Number.isInteger(n) ? 0 : 2, minimumFractionDigits: Number.isInteger(n) || c === 'JPY' ? 0 : 2 }).format(n);
};
