/**
 * Multi-profile management: Sam and Vino (plus additional profiles).
 * Each profile has its own isolated IndexedDB database, settings (widgets, preferences,
 * notification thresholds), and Supabase sync key.
 *
 * Sam keeps the legacy `samdaniel-main` ID and `'life-os'` IndexedDB name so
 * 100% of existing local and cloud data is preserved untouched.
 */
import { useSyncExternalStore } from 'react';

export interface Profile {
  id: string;
  displayName: string;
  color: string;
  avatarData?: string;
  archived?: boolean;
  createdAt: string;
  /** Supabase sync_key for this profile's cloud workspace. */
  syncKey: string;
}

const PROFILES_KEY = 'daymark:profiles';
const ACTIVE_KEY = 'daymark:activeProfile';

export const DEFAULT_PROFILES: Profile[] = [
  {
    id: 'samdaniel-main',
    displayName: 'Sam',
    color: '#5D7296',
    createdAt: '2026-01-01T00:00:00.000Z',
    syncKey: 'samdaniel-main',
  },
  {
    id: 'vino-main',
    displayName: 'Vino',
    color: '#B57B8C',
    createdAt: '2026-01-01T00:00:00.000Z',
    syncKey: 'vino-main',
  },
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
}

/** Deduplicate and ensure both default profiles (Sam & Vino) always exist exactly once. */
function loadInitialProfiles(): Profile[] {
  const saved = readJson<Profile[]>(PROFILES_KEY, []);
  const map = new Map<string, Profile>();
  for (const p of DEFAULT_PROFILES) map.set(p.id, { ...p });
  if (Array.isArray(saved)) {
    for (const p of saved) {
      if (p && typeof p.id === 'string' && typeof p.displayName === 'string') {
        map.set(p.id, p);
      }
    }
  }
  const list = [...map.values()];
  writeJson(PROFILES_KEY, list);
  return list;
}

let profiles: Profile[] = loadInitialProfiles();
let activeId: string = (() => {
  const saved = readJson<string>(ACTIVE_KEY, 'samdaniel-main');
  return profiles.some(p => p.id === saved && !p.archived) ? saved : 'samdaniel-main';
})();

const listeners = new Set<() => void>();
const computeSnapshot = () => ({
  profiles,
  activeId,
  active: profiles.find(p => p.id === activeId) ?? profiles[0] ?? DEFAULT_PROFILES[0],
});
let snapshot = computeSnapshot();
const emit = () => {
  snapshot = computeSnapshot();
  listeners.forEach(f => f());
};

export const listProfiles = (): Profile[] => profiles;
export const getActiveProfileId = (): string => activeId;
export const getActiveProfile = (): Profile => snapshot.active;

/** IndexedDB database name for a profile. Sam keeps `'life-os'` for zero-migration safety. */
export const profileDbName = (id: string = activeId): string =>
  id === 'samdaniel-main' ? 'life-os' : `life-os:${id}`;

/** localStorage settings key for a profile. Sam keeps `'life-os:settings'` for zero-migration safety. */
export const profileSettingsKey = (id: string = activeId): string =>
  id === 'samdaniel-main' ? 'life-os:settings' : `life-os:settings:${id}`;

export function useProfiles() {
  return useSyncExternalStore(
    f => { listeners.add(f); return () => listeners.delete(f); },
    () => snapshot,
  );
}

export function createProfile(displayName: string, color = '#6E85AD'): Profile {
  const name = displayName.trim();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profile';
  let id = `${slug}-${Date.now().toString(36)}`;
  if (profiles.some(p => p.id === id)) id = `${id}-${Math.random().toString(36).slice(2, 5)}`;
  const next: Profile = {
    id,
    displayName: name,
    color,
    createdAt: new Date().toISOString(),
    syncKey: id,
  };
  profiles = [...profiles, next];
  writeJson(PROFILES_KEY, profiles);
  emit();
  return next;
}

export function updateProfile(id: string, patch: Partial<Pick<Profile, 'displayName' | 'color' | 'avatarData' | 'archived' | 'syncKey'>>) {
  profiles = profiles.map(p => (p.id === id ? { ...p, ...patch } : p));
  writeJson(PROFILES_KEY, profiles);
  emit();
}

export function setActiveProfile(id: string) {
  if (!profiles.some(p => p.id === id)) return;
  activeId = id;
  writeJson(ACTIVE_KEY, id);
  emit();
}
