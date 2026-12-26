/** Shared bento-architectural UI primitives. */
import { useEffect, useRef, useState } from 'react';
import { LuArrowUpRight, LuCheck, LuChevronLeft, LuChevronRight, LuX } from 'react-icons/lu';
import { fmtMonth, monthOf, shiftMonth, today } from '../core/dates';

export const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export function Button({ variant = 'ghost', className = '', children, ...p }: any) {
  return <button type="button" {...p} className={cx(
    'inline-flex items-center justify-center gap-2 rounded-[2px] px-3.5 min-h-9 text-xs font-mono uppercase tracking-[0.08em] transition-colors disabled:opacity-40',
    variant === 'primary' && 'bg-accent text-ink hover:bg-accent-strong',
    variant === 'stone' && 'bg-stone text-stone-ink hover:bg-stone/90',
    variant === 'ghost' && 'border border-line bg-surface text-fg hover:bg-raised',
    variant === 'danger' && 'border border-bad/40 text-bad hover:bg-bad/10',
    variant === 'quiet' && 'text-muted hover:text-fg hover:bg-raised',
    className
  )}>{children}</button>;
}

export function IconButton({ label, children, className = '', ...p }: any) {
  return <button type="button" aria-label={label} title={label} {...p}
    className={cx('grid size-9 shrink-0 place-items-center rounded-[2px] text-muted transition-colors hover:bg-raised hover:text-fg', className)}>{children}</button>;
}

export function ArrowPill({ label, onClick, variant = 'light' }: { label: string; onClick: () => void; variant?: 'light' | 'dark' }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick}
    className={cx('grid size-7 shrink-0 place-items-center rounded-full transition-transform hover:scale-105',
      variant === 'dark' ? 'bg-stone-ink text-stone' : 'bg-fg text-bg')}>
    <LuArrowUpRight size={14} strokeWidth={2.2} />
  </button>;
}

export function Card({ title, action, children, className = '', tone = 'default' }: any) {
  const isAccent = tone === 'accent';
  const isStone = tone === 'stone';
  return <section className={cx(
    'min-w-0 rounded-[2px] border p-4 sm:p-5',
    isAccent ? 'border-accent bg-accent text-ink' :
      isStone ? 'border-stone bg-stone text-stone-ink' :
        'border-line bg-surface text-fg',
    className
  )}>
    {(title || action) && <header className="mb-3 flex min-h-7 items-center justify-between gap-3">
      <h2 className={cx('font-mono text-[11px] font-medium uppercase tracking-[0.14em]',
        isAccent ? 'text-ink/85' : isStone ? 'text-stone-ink/80' : 'text-muted')}>{title}</h2>
      {action}
    </header>}
    {children}
  </section>;
}

export const Empty = ({ children, action }: any) => <div className="flex flex-col items-start gap-3 py-3 text-sm text-muted"><p>{children}</p>{action}</div>;

export const Badge = ({ tone = 'plain', children }: any) => <span className={cx(
  'inline-block whitespace-nowrap rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em]',
  tone === 'plain' && 'border-line text-muted',
  tone === 'good' && 'border-accent/60 bg-accent/15 text-ink',
  tone === 'warn' && 'border-warn/50 text-warn',
  tone === 'bad' && 'border-bad/50 text-bad'
)}>{children}</span>;

export function Stat({ label, value, denom, hint, tone, variant = 'default', action }: any) {
  const isAccent = variant === 'accent';
  const isStone = variant === 'stone';
  return <div className={cx(
    'flex min-w-0 flex-col justify-between rounded-[2px] border p-4 sm:p-5',
    isAccent ? 'border-accent bg-accent text-ink' :
      isStone ? 'border-stone bg-stone text-stone-ink' :
        'border-line bg-surface text-fg'
  )}>
    <div className="flex items-center justify-between gap-2">
      <span className={cx('font-mono text-[11px] uppercase tracking-[0.14em]',
        isAccent ? 'text-ink/85' : isStone ? 'text-stone-ink/75' : 'text-muted')}>{label}</span>
      {action || <span className={cx('font-mono text-xs', isAccent ? 'text-ink/60' : isStone ? 'text-stone-ink/50' : 'text-muted/50')}>⋮</span>}
    </div>
    <div className="mt-5 flex items-baseline justify-between gap-2">
      <div className={cx('truncate font-mono text-3xl font-medium tracking-tight tabular-nums',
        !isAccent && !isStone && tone === 'good' && 'text-accent-strong',
        !isAccent && !isStone && tone === 'bad' && 'text-bad')}>{value}</div>
      {denom && <span className={cx('shrink-0 font-mono text-xs tabular-nums',
        isAccent ? 'text-ink/85' : isStone ? 'text-stone-ink/75' : 'text-muted')}>/ {denom}</span>}
    </div>
    {hint && <div className={cx('mt-2 truncate font-mono text-[11px]',
      isAccent ? 'text-ink/80' : isStone ? 'text-stone-ink/75' : 'text-muted')}>{hint}</div>}
  </div>;
}

export function Ring({ value, max, label, center, testId }: { value: number; max: number; label: string; center: string; testId?: string }) {
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const r = 46;
  const c = 2 * Math.PI * r;
  const dash = c * pct;
  return <div className="relative mx-auto grid size-32 place-items-center">
    <svg viewBox="0 0 108 108" className="size-full -rotate-90" aria-hidden="true">
      <circle cx="54" cy="54" r={r} fill="none" stroke="var(--color-raised)" strokeWidth="4" />
      <circle cx="54" cy="54" r={r} fill="none" stroke="var(--color-accent)" strokeWidth="4"
        strokeDasharray={`${dash} ${c}`} strokeLinecap="butt" />
    </svg>
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
      <span className="font-mono text-2xl font-medium tracking-tight tabular-nums text-fg" data-testid={testId}>{center}</span>
      <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">{label}</span>
    </div>
  </div>;
}

export function MiniBarChart({ bars }: { bars: { label: string; value: number; active?: boolean; sub?: string }[] }) {
  const max = Math.max(1, ...bars.map(b => b.value));
  return <div className="flex h-28 items-end gap-2 pt-4">
    {bars.map(b => {
      const h = Math.max(8, Math.round((b.value / max) * 100));
      return <div key={b.label} className="group flex flex-1 flex-col items-center gap-1.5">
        {b.active && b.sub && <span className="font-mono text-[10px] leading-tight text-fg tabular-nums">{b.sub}</span>}
        <div className="flex w-full flex-1 items-end">
          <div style={{ height: `${h}%` }}
            className={cx('w-full rounded-[1px] transition-colors',
              b.active ? 'bg-accent' : 'bg-stone/85 group-hover:bg-stone')} title={`${b.label}: ${b.sub || b.value}`} />
        </div>
        <span className={cx('font-mono text-[9px] uppercase tracking-wider', b.active ? 'text-fg' : 'text-muted')}>{b.label}</span>
      </div>;
    })}
  </div>;
}

export function Tabs({ value, onChange, options }: { value: string; onChange: (v: any) => void; options: [string, string][] }) {
  return <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-[2px] border border-line bg-surface p-1">
    {options.map(([v, label]) => <button type="button" key={v} onClick={() => onChange(v)} aria-pressed={value === v}
      className={cx('min-h-8 whitespace-nowrap rounded-[2px] px-3 font-mono text-xs uppercase tracking-[0.08em] transition-colors',
        value === v ? 'bg-accent text-ink' : 'text-muted hover:text-fg')}>{label}</button>)}
  </div>;
}

export function Check({ checked, onClick, label }: any) {
  return <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={onClick} className="grid size-9 shrink-0 place-items-center">
    <span className={cx('grid size-[18px] place-items-center rounded-[2px] border transition-colors',
      checked ? 'border-accent bg-accent text-ink' : 'border-muted/60 hover:border-accent')}>
      {checked && <LuCheck size={13} strokeWidth={3} />}</span>
  </button>;
}

export function Bar({ value, max, tone = 'accent' }: { value: number; max: number; tone?: string }) {
  return <div className="h-1.5 overflow-hidden rounded-[1px] bg-raised">
    <div className={cx('h-full transition-all', tone === 'accent' ? 'bg-accent' : 'bg-stone')} style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
  </div>;
}

export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const now = monthOf(today());
  return <div className="flex items-center gap-0.5 rounded-[2px] border border-line bg-surface px-1 py-0.5">
    <IconButton label="Previous month" className="!size-7" onClick={() => onChange(shiftMonth(month, -1))}><LuChevronLeft size={14} /></IconButton>
    <label className="relative min-w-32 cursor-pointer px-2 py-1 text-center font-mono text-xs uppercase tracking-[0.08em] hover:text-fg">
      <span data-testid="month-label">{fmtMonth(month)}</span>
      <input type="month" aria-label="Choose month" value={month} onChange={(e: any) => e.target.value && onChange(e.target.value)}
        onClick={(e: any) => { try { e.target.showPicker?.(); } catch { /* not allowed in some frames */ } }}
        className="absolute inset-0 w-full cursor-pointer opacity-0" />
    </label>
    <IconButton label="Next month" className="!size-7" onClick={() => onChange(shiftMonth(month, 1))}><LuChevronRight size={14} /></IconButton>
    {month !== now && <Button variant="quiet" className="!min-h-7 !px-2 !text-[10px]" onClick={() => onChange(now)}>Today</Button>}
  </div>;
}

export function Modal({ title, onClose, children, footer }: any) {
  const ref = useRef(null as any);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as any;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && [...document.querySelectorAll('[role=dialog]')].pop() === ref.current) { e.stopImmediatePropagation(); close.current(); } };
    document.addEventListener('keydown', key);
    if (!ref.current.contains(document.activeElement)) (ref.current.querySelector('[data-autofocus]') || ref.current).focus();
    return () => { document.removeEventListener('keydown', key); before?.focus?.(); };
  }, []);
  return <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 sm:items-center sm:p-6"
    onMouseDown={(e: any) => e.target === e.currentTarget && onClose()}>
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
      className="sheet flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-[2px] border border-line bg-surface outline-none sm:rounded-[2px]">
      <header className="flex items-center justify-between gap-3 border-b border-line py-2.5 pl-5 pr-2">
        <h2 className="truncate font-mono text-xs font-semibold uppercase tracking-[0.12em]">{title}</h2>
        <IconButton label="Close" onClick={onClose}><LuX size={16} /></IconButton></header>
      <div className="min-h-0 overflow-y-auto p-5">{children}</div>
      {footer && <footer className="safe-bottom flex flex-wrap items-center justify-end gap-2 border-t border-line p-3">{footer}</footer>}
    </div>
  </div>;
}

export interface Field {
  key: string; label: string;
  type?: 'text' | 'number' | 'date' | 'time' | 'textarea' | 'select' | 'checkbox' | 'weekdays';
  options?: [string, string][]; required?: boolean; half?: boolean; placeholder?: string; hint?: string;
  show?: (v: any) => boolean;
  onAdd?: (name: string) => string;
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Form({ fields, values, set, errors, onEnter }: any) {
  const [adding, setAdding] = useState(null as null | { key: string; text: string });
  const input = 'w-full min-h-10 rounded-[2px] border border-line bg-bg px-3 text-[16px] sm:text-sm text-fg outline-none focus:border-accent';
  return <div className="grid grid-cols-2 gap-x-3 gap-y-4">
    {(fields as Field[]).filter(f => !f.show || f.show(values)).map((f, index) => {
      const id = 'f-' + f.key;
      const v = values[f.key] ?? '';
      const common = { id, name: f.key, className: input, 'aria-invalid': !!errors[f.key], ...(index === 0 ? { 'data-autofocus': true } : {}) };
      let control;
      if (f.type === 'textarea') control = <textarea {...common} rows={2} className={input + ' py-2'} value={v} onChange={(e: any) => set(f.key, e.target.value)} />;
      else if (f.type === 'select' && adding?.key === f.key) {
        const commit = () => { if (adding!.text.trim()) set(f.key, f.onAdd!(adding!.text.trim())); setAdding(null); };
        control = <div className="flex gap-2">
          <input {...common} autoFocus placeholder="New name" value={adding.text} onChange={(e: any) => setAdding({ key: f.key, text: e.target.value })}
            onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
          <Button onClick={commit}>Add</Button></div>;
      } else if (f.type === 'select') control = <select {...common} value={v}
        onChange={(e: any) => e.target.value === '__new' ? setAdding({ key: f.key, text: '' }) : set(f.key, e.target.value)}>
        {f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        {f.onAdd && <option value="__new">+ New…</option>}
      </select>;
      else if (f.type === 'checkbox') return <label key={f.key} className="col-span-2 flex min-h-10 items-center gap-3 text-sm">
        <input type="checkbox" id={id} checked={!!v} onChange={(e: any) => set(f.key, e.target.checked)} className="size-4 accent-[var(--color-accent)]" />{f.label}</label>;
      else if (f.type === 'weekdays') control = <div className="grid grid-cols-7 gap-1">{DAYS.map((d, i) => {
        const on = (v || []).includes(i);
        return <button type="button" key={d} aria-pressed={on} onClick={() => set(f.key, on ? v.filter((x: number) => x !== i) : [...(v || []), i])}
          className={cx('min-h-9 rounded-[2px] border font-mono text-[11px] uppercase', on ? 'border-accent bg-accent text-ink' : 'border-line text-muted')}>{d}</button>;
      })}</div>;
      else control = <input {...common} type={f.type || 'text'} value={v} placeholder={f.placeholder} autoComplete="off"
        {...(f.type === 'number' ? { min: 0, step: 'any', inputMode: 'decimal' } : {})}
        onChange={(e: any) => set(f.key, e.target.value)} onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); onEnter?.(); } }} />;
      return <div key={f.key} className={cx('min-w-0', f.half ? 'col-span-2 min-[420px]:col-span-1' : 'col-span-2')}>
        <label htmlFor={id} className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-muted">{f.label}{f.required && ' *'}</label>
        {control}
        {errors[f.key] ? <p className="mt-1 text-xs text-bad" role="alert">{errors[f.key]}</p> : f.hint && <p className="mt-1 text-xs text-muted">{f.hint}</p>}
      </div>;
    })}
  </div>;
}

export function FormModal({ title, fields, initial, onSave, onClose, saveLabel = 'Save', extra, before }: any) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({} as Record<string, string>);
  const latest = useRef(values); latest.current = values;
  const set = (k: string, v: any) => setValues((s: any) => ({ ...s, [k]: v }));
  const submit = () => {
    const vals = latest.current;
    const list: Field[] = typeof fields === 'function' ? fields(vals) : fields;
    const errs: Record<string, string> = {};
    for (const f of list) {
      if (f.show && !f.show(vals)) continue;
      const v = vals[f.key];
      if (f.required && !String(v ?? '').trim()) errs[f.key] = `Enter ${f.label.toLowerCase()}.`;
      else if (f.type === 'number' && v !== '' && v != null && !(Number(v) >= 0)) errs[f.key] = 'Use a number of 0 or more.';
    }
    setErrors(errs);
    if (!Object.keys(errs).length) { onSave(vals); onClose(); }
  };
  return <Modal title={title} onClose={onClose} footer={<>
    <div className="mr-auto flex flex-wrap gap-2">{extra}</div>
    <Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} data-testid="save">{saveLabel}</Button></>}>
    {before?.(values, set)}
    <Form fields={typeof fields === 'function' ? fields(values) : fields} values={values} set={set} errors={errors} onEnter={submit} />
  </Modal>;
}
