/**
 * Lightweight Supabase Auth REST client (zero external SDKs).
 * Uses only the public project URL and publishable/anon key configured in Settings.
 * Never stores passwords, service-role keys, or recovery secrets in client storage.
 */
import { useSyncExternalStore } from 'react';
import { getSettings } from './settings';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // unix seconds
  userId: string;
  email: string;
  displayName: string;
  mustChangePassword?: boolean;
  isAdmin?: boolean;
}

/** Map custom Daymark User IDs (e.g. samdanielraj@daymark) to valid Supabase Auth identifiers. */
export function normalizeUserId(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.endsWith('@daymark')) return `${trimmed}.local`;
  return trimmed;
}

const SESSION_KEY = 'daymark:authSession';
const readSession = (): AuthSession | null => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as AuthSession;
    if (!s?.accessToken || !s?.expiresAt || s.expiresAt * 1000 <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
};

let session: AuthSession | null = readSession();
let failedAttempts = 0;
let lockedUntil = 0;
const listeners = new Set<() => void>();
let snapshot: { session: AuthSession | null; isAuthenticated: boolean; mustChangePassword: boolean; isAdmin: boolean } = {
  session,
  isAuthenticated: !!session,
  mustChangePassword: !!session?.mustChangePassword,
  isAdmin: !!session?.isAdmin,
};

const emit = () => {
  snapshot = { session, isAuthenticated: !!session, mustChangePassword: !!session?.mustChangePassword, isAdmin: !!session?.isAdmin };
  listeners.forEach(f => f());
};

const baseUrl = () => getSettings().supabaseUrl.trim().replace(/\/+$/, '');
const anonKey = () => getSettings().supabaseKey.trim();

export const getAuthSession = () => session;
export const useAuth = () =>
  useSyncExternalStore(
    f => { listeners.add(f); return () => listeners.delete(f); },
    () => snapshot,
  );

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string; valid: boolean } {
  const len = pw.length;
  const hasLower = /[a-z]/.test(pw);
  const hasUpper = /[A-Z]/.test(pw);
  const hasNum = /\d/.test(pw);
  const hasSym = /[^a-zA-Z0-9]/.test(pw);
  const classes = [hasLower, hasUpper, hasNum, hasSym].filter(Boolean).length;
  if (len === 0) return { score: 0, label: '', valid: false };
  if (len < 12) return { score: 1, label: 'Too short (min 12 chars)', valid: false };
  if (classes >= 4 && len >= 16) return { score: 4, label: 'Strong passphrase', valid: true };
  if (classes >= 3) return { score: 3, label: 'Strong', valid: true };
  if (classes >= 2) return { score: 2, label: 'Fair — add numbers or symbols', valid: true };
  return { score: 1, label: 'Weak — mix character types', valid: true };
}

function saveSession(data: any): AuthSession {
  const meta = data.user?.user_metadata || {};
  const s: AuthSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    userId: data.user?.id || '',
    email: data.user?.email || '',
    displayName: meta.display_name || data.user?.email?.split('@')[0] || 'User',
    mustChangePassword: meta.must_change_password === true,
    isAdmin: meta.is_admin === true,
  };
  session = s;
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* private mode */ }
  emit();
  return s;
}

export async function signUp(email: string, password: string, displayName: string): Promise<string> {
  const check = passwordStrength(password);
  if (!check.valid) throw new Error('Password must be at least 12 characters long.');
  const res = await fetch(`${baseUrl()}/auth/v1/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anonKey() },
    body: JSON.stringify({ email: email.trim(), password, data: { display_name: displayName.trim() } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.msg || body?.error_description || 'Could not create account.');
  if (body.access_token) {
    saveSession(body);
    return 'Account created and signed in.';
  }
  return 'Account created. Check your email to confirm before signing in.';
}

export async function signIn(email: string, password: string): Promise<AuthSession> {
  if (Date.now() < lockedUntil) {
    const secs = Math.ceil((lockedUntil - Date.now()) / 1000);
    throw new Error(`Too many attempts. Please wait ${secs}s and try again.`);
  }
  const res = await fetch(`${baseUrl()}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anonKey() },
    body: JSON.stringify({ email: normalizeUserId(email), password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    failedAttempts += 1;
    if (failedAttempts >= 5) {
      lockedUntil = Date.now() + Math.min(60_000, failedAttempts * 5_000);
    }
    // Generic message — do not reveal whether the account exists
    throw new Error('Invalid User ID or password.');
  }
  failedAttempts = 0;
  lockedUntil = 0;
  return saveSession(body);
}

export async function signOut(): Promise<void> {
  const tok = session?.accessToken;
  session = null;
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  emit();
  if (tok) {
    await fetch(`${baseUrl()}/auth/v1/logout`, {
      method: 'POST',
      headers: { apikey: anonKey(), Authorization: `Bearer ${tok}` },
    }).catch(() => {});
  }
}

export async function resetPassword(email: string): Promise<void> {
  const res = await fetch(`${baseUrl()}/auth/v1/recover`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anonKey() },
    body: JSON.stringify({ email: email.trim() }),
  });
  if (!res.ok) throw new Error('Could not send password reset email.');
}

export async function updatePassword(newPassword: string): Promise<void> {
  if (!session?.accessToken) throw new Error('Sign in first to change your password.');
  const check = passwordStrength(newPassword);
  if (!check.valid) throw new Error('Password must be at least 12 characters long.');
  const res = await fetch(`${baseUrl()}/auth/v1/user`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', apikey: anonKey(), Authorization: `Bearer ${session.accessToken}` },
    body: JSON.stringify({
      password: newPassword,
      data: { must_change_password: false, password_changed_at: new Date().toISOString() },
    }),
  });
  if (!res.ok) throw new Error('Could not update password.');
  if (session) {
    session = { ...session, mustChangePassword: false };
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch { /* ignore */ }
    emit();
  }
}
