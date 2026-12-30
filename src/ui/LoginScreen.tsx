/** Full-screen authentication gate & mandatory first-time password change screen. */
import { useState } from 'react';
import { LuEye, LuEyeOff, LuLayoutGrid, LuLock, LuShieldCheck } from 'react-icons/lu';
import { passwordStrength, signIn, signOut, updatePassword, useAuth } from '../core/auth';
import { switchProfile } from '../core/store';
import { Button, cx } from './kit';

export function LoginScreen() {
  const auth = useAuth();
  const [userId, setUserId] = useState('');
  const [pw, setPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const inputCls = 'min-h-11 w-full rounded-[2px] border border-line bg-bg px-3 text-sm text-fg outline-none focus:border-accent';
  const lblCls = 'mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted';

  const handleLogin = async (e: any) => {
    e?.preventDefault?.();
    setErr('');
    if (!userId.trim() || !pw) { setErr('Enter your User ID and password.'); return; }
    setBusy(true);
    try {
      const s = await signIn(userId, pw);
      const idLow = s.email.toLowerCase();
      if (idLow.includes('vinoliya')) await switchProfile('vino-main');
      else if (idLow.includes('samdanielraj')) await switchProfile('samdaniel-main');
      setPw('');
    } catch (x: any) {
      setErr(x?.message || 'Invalid User ID or password.');
    } finally {
      setBusy(false);
    }
  };

  const strength = passwordStrength(newPw);
  const handleForceChange = async (e: any) => {
    e?.preventDefault?.();
    setErr('');
    if (!strength.valid) { setErr('New password must be at least 12 characters long.'); return; }
    if (newPw !== confirmPw) { setErr('Passwords do not match.'); return; }
    const emailBase = (auth.session?.email || '').replace(/\.local$/i, '').toLowerCase();
    if (newPw.toLowerCase() === emailBase) { setErr('New password cannot match your initial User ID.'); return; }
    setBusy(true);
    try {
      await updatePassword(newPw);
      setNewPw('');
      setConfirmPw('');
    } catch (x: any) {
      setErr(x?.message || 'Could not update password.');
    } finally {
      setBusy(false);
    }
  };

  if (auth.isAuthenticated && auth.mustChangePassword) {
    return <div className="grid min-h-dvh place-items-center bg-bg p-4">
      <form onSubmit={handleForceChange} className="w-full max-w-sm rounded-[2px] border border-line bg-surface p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-[2px] bg-accent text-ink"><LuLock size={16} /></span>
          <div>
            <h1 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-fg">Change Password</h1>
            <p className="font-mono text-[10px] text-muted">Required before first access</p>
          </div>
        </div>
        <div className="flex flex-col gap-3.5">
          <div>
            <label className={lblCls}>New Password (min 12 chars)</label>
            <div className="relative">
              <input type={showPw ? 'text' : 'password'} autoComplete="new-password" className={inputCls + ' pr-10'} value={newPw} onChange={(e: any) => setNewPw(e.target.value)} />
              <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-fg">
                {showPw ? <LuEyeOff size={15} /> : <LuEye size={15} />}
              </button>
            </div>
            {newPw.length > 0 && <div className="mt-1.5">
              <div className="flex gap-1">
                {[1, 2, 3, 4].map(n => (
                  <div key={n} className={cx('h-1 flex-1 rounded-full', strength.score >= n ? (strength.score >= 3 ? 'bg-accent-strong' : strength.score === 2 ? 'bg-warn' : 'bg-bad') : 'bg-raised')} />
                ))}
              </div>
              <p className="mt-1 font-mono text-[10px] text-muted">{strength.label}</p>
            </div>}
          </div>
          <div>
            <label className={lblCls}>Confirm New Password</label>
            <input type={showPw ? 'text' : 'password'} autoComplete="new-password" className={inputCls} value={confirmPw} onChange={(e: any) => setConfirmPw(e.target.value)} />
          </div>
          {err && <p className="text-xs text-bad" role="alert">{err}</p>}
          <Button type="submit" variant="primary" disabled={busy} className="w-full !min-h-11">{busy ? 'Saving…' : 'Save New Password'}</Button>
          <Button variant="quiet" onClick={() => signOut()} className="w-full">Sign out</Button>
        </div>
      </form>
    </div>;
  }

  return <div className="grid min-h-dvh place-items-center bg-bg p-4">
    <form onSubmit={handleLogin} className="w-full max-w-sm rounded-[2px] border border-line bg-surface p-6">
      <div className="mb-6 flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-[2px] bg-accent text-ink"><LuLayoutGrid size={17} /></span>
        <div>
          <h1 className="font-mono text-sm font-semibold uppercase tracking-[0.18em] text-fg">Daymark</h1>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Private Access</p>
        </div>
      </div>

      <div className="flex flex-col gap-3.5">
        <div>
          <label className={lblCls}>User ID</label>
          <input data-autofocus autoComplete="username" className={inputCls} placeholder="Enter your User ID" value={userId} onChange={(e: any) => setUserId(e.target.value)} />
        </div>
        <div>
          <label className={lblCls}>Password</label>
          <div className="relative">
            <input type={showPw ? 'text' : 'password'} autoComplete="current-password" className={inputCls + ' pr-10'} placeholder="Enter your password" value={pw} onChange={(e: any) => setPw(e.target.value)} />
            <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-fg">
              {showPw ? <LuEyeOff size={15} /> : <LuEye size={15} />}
            </button>
          </div>
        </div>
        {err && <p className="text-xs text-bad" role="alert">{err}</p>}
        <Button type="submit" variant="primary" disabled={busy} className="mt-1 w-full !min-h-11">{busy ? 'Signing in…' : 'Sign In'}</Button>
      </div>

      <p className="mt-5 flex items-center justify-center gap-1.5 font-mono text-[10px] text-muted">
        <LuShieldCheck size={12} className="text-accent-strong" />
        Authorised users only · Secured by Supabase Auth
      </p>
    </form>
  </div>;
}
