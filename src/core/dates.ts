import type { ISODate, Month } from './types';
const p = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date): ISODate => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
export const parse = (s: ISODate) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1, 12); };
export const today = () => iso(new Date());
export const monthOf = (s: ISODate): Month => s.slice(0, 7);
export const addDays = (s: ISODate, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
/** Adds months, clamping to the end of shorter months (31 Jan + 1 = 28/29 Feb). */
export const addMonths = (s: ISODate, n: number) => {
  const d = parse(s); const day = d.getDate();
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
  t.setDate(Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return iso(t);
};
export const shiftMonth = (m: Month, n: number): Month => monthOf(addMonths(m + '-01', n));
export const monthStart = (m: Month) => m + '-01';
export const monthEnd = (m: Month) => addDays(addMonths(m + '-01', 1), -1);
export const diffDays = (a: ISODate, b: ISODate) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const fmtMonth = (m: Month, short = false) => parse(m + '-01').toLocaleDateString('en-IN', { month: short ? 'short' : 'long', year: 'numeric' });
export const fmtDate = (s: ISODate) => s ? parse(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(s.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) }) : '';
export const relDate = (s: ISODate) => {
  const n = diffDays(today(), s);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : fmtDate(s);
};
export const isDate = (s: unknown): s is ISODate => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;
