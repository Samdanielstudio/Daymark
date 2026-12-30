/** Supabase Auth modal: Sign in, Create account, Forgot password, Change password. */
import { useState } from 'react';
import { LuEye, LuEyeOff, LuShieldCheck } from 'react-icons/lu';
import { passwordStrength, resetPassword, signIn, signUp, updatePassword } from '../core/auth';
import { useUI } from './context';
import { Button, cx, Modal, Tabs } from './kit';

export function AuthModal({ initialMode = 'signin', onClose }: { initialMode?: 'signin' | 'signup' | 'forgot' | 'change'; onClose: () => void }) {
  const ui = useUI();
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot' | 'change'>(initialMode);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pw, setPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const strength = passwordStrength(pw);
  const inputCls = 'min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 text-sm text-fg outline-none focus:border-accent';
  const lblCls = 'mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted';

  const submit = async () => {
    setErr('');
    if (mode === 'forgot') {
      if (!email.trim()) return setErr('Enter your email address.');
      setBusy(true);
      try {
        await resetPassword(email);
        ui.toast('If that account exists, a reset email has been sent.');
        onClose();
      } catch (e: any) { setErr(e.message); }
      finally { setBusy(false); }
      return;
    }
    if (mode === 'change') {
      if (!strength.valid) return setErr('Password must be at least 12 characters long.');
      if (pw !== confirmPw) return setErr('Passwords do not match.');
      setBusy(true);
      try {
        await updatePassword(pw);
        ui.toast('Password updated');
        onClose();
      } catch (e: any) { setErr(e.message); }
      finally { setBusy(false); }
      return;
    }
    if (!email.trim() || !pw) return setErr('Enter your email and password.');
    if (mode === 'signup') {
      if (!displayName.trim()) return setErr('Enter a display name (e.g. Sam or Vino).');
      if (!strength.valid) return setErr('Password must be at least 12 characters long.');
      if (pw !== confirmPw) return setErr('Passwords do not match.');
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        const s = await signIn(email, pw);
        ui.toast(`Signed in as ${s.displayName}`);
      } else {
        const msg = await signUp(email, pw, displayName);
        ui.toast(msg);
      }
      onClose();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const title = mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Reset password' : 'Change password';

  return <Modal title={title} onClose={onClose} footer={<>
    <Button onClick={onClose}>Cancel</Button>
    <Button variant="primary" disabled={busy} onClick={submit}>{busy ? 'Please wait…' : title}</Button>
  </>}>
    <div className="flex flex-col gap-3.5">
      {(mode === 'signin' || mode === 'signup') && (
        <Tabs value={mode} onChange={(m: any) => { setMode(m); setErr(''); }} options={[['signin', 'Sign in'], ['signup', 'Create account']]} />
      )}

      {mode !== 'change' && (
        <div>
          <label className={lblCls}>Email</label>
          <input data-autofocus type="email" autoComplete="email" className={inputCls} value={email} onChange={(e: any) => setEmail(e.target.value)} placeholder="you@example.com" />
        </div>
      )}

      {mode === 'signup' && (
        <div>
          <label className={lblCls}>Display name</label>
          <input className={inputCls} value={displayName} onChange={(e: any) => setDisplayName(e.target.value)} placeholder="Sam or Vino" />
        </div>
      )}

      {mode !== 'forgot' && (
        <div>
          <label className={lblCls}>{mode === 'change' ? 'New password' : 'Password'}</label>
          <div className="relative">
            <input
              type={showPw ? 'text' : 'password'}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              className={inputCls + ' pr-10'}
              value={pw}
              onChange={(e: any) => setPw(e.target.value)}
            />
            <button type="button" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw(v => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-fg">
              {showPw ? <LuEyeOff size={15} /> : <LuEye size={15} />}
            </button>
          </div>
          {(mode === 'signup' || mode === 'change') && pw.length > 0 && (
            <div className="mt-1.5">
              <div className="flex gap-1">
                {[1, 2, 3, 4].map(n => (
                  <div key={n} className={cx('h-1 flex-1 rounded-full',
                    strength.score >= n ? (strength.score >= 3 ? 'bg-accent-strong' : strength.score === 2 ? 'bg-warn' : 'bg-bad') : 'bg-raised')} />
                ))}
              </div>
              <p className="mt-1 font-mono text-[10px] text-muted">{strength.label}</p>
            </div>
          )}
        </div>
      )}

      {(mode === 'signup' || mode === 'change') && (
        <div>
          <label className={lblCls}>Confirm password</label>
          <input type={showPw ? 'text' : 'password'} autoComplete="new-password" className={inputCls} value={confirmPw} onChange={(e: any) => setConfirmPw(e.target.value)} />
        </div>
      )}

      {mode === 'signin' && (
        <button type="button" className="self-start font-mono text-[10px] uppercase tracking-wider text-accent-strong hover:underline" onClick={() => { setMode('forgot'); setErr(''); }}>
          Forgot password?
        </button>
      )}

      <p className="flex items-start gap-1.5 font-mono text-[10px] text-muted">
        <LuShieldCheck size={12} className="mt-0.5 shrink-0 text-accent-strong" />
        Handled directly by Supabase Auth. Passwords are never stored in browser storage or application tables.
      </p>

      {err && <p className="text-xs text-bad" role="alert">{err}</p>}
    </div>
  </Modal>;
}
