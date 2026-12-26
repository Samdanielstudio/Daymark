/** Recurrence and occurrence logic. Pure functions, no storage, no UI. */
import { addDays, addMonths, diffDays, monthEnd, monthOf, monthStart, parse, shiftMonth, today } from './dates';
import type { Data, ISODate, Item, Month, Recurrence, Series } from './types';

export function occurrenceDates(rec: Recurrence, start: ISODate, from: ISODate, to: ISODate): ISODate[] {
  if (rec.freq === 'none') return start >= from && start <= to ? [start] : [];
  const end = rec.until && rec.until < to ? rec.until : to;
  const lower = from > start ? from : start;
  if (lower > end) return [];
  const n = Math.max(1, Math.floor(rec.interval || 1));
  const unit = rec.freq === 'daily' ? 'day' : rec.freq === 'weekly' ? 'week' : rec.freq === 'yearly' ? 'year' : rec.freq === 'custom' ? rec.unit || 'day' : 'month';
  const every = rec.freq === 'custom' ? n : rec.freq === 'quarterly' ? 3 : 1;
  const out: ISODate[] = [];
  const LIMIT = 2000;
  if (unit === 'week' && rec.freq === 'custom' && rec.weekdays?.length) {
    const weekStart = addDays(start, -((parse(start).getDay() + 6) % 7));
    for (let d = lower; d <= end && out.length < LIMIT; d = addDays(d, 1)) {
      if (Math.floor(diffDays(weekStart, d) / 7) % every === 0 && rec.weekdays.includes(parse(d).getDay())) out.push(d);
    }
    return out;
  }
  const at = (i: number) => unit === 'day' ? addDays(start, i * every) : unit === 'week' ? addDays(start, i * every * 7)
    : addMonths(start, i * every * (unit === 'year' ? 12 : 1));
  // jump close to the lower bound instead of walking from a very old start date
  const span = unit === 'day' ? every : unit === 'week' ? every * 7 : every * (unit === 'year' ? 366 : 31);
  for (let i = Math.max(0, Math.floor(diffDays(start, lower) / span) - 1); out.length < LIMIT; i++) {
    const d = at(i);
    if (d > end) break;
    if (d >= lower) out.push(d);
  }
  return out;
}

export const makeItem = (s: Series, date: ISODate): Item => ({
  id: `${s.id}@${date}`, seriesId: s.id, kind: s.kind, date, rec: s.rec.freq, status: 'pending',
  title: s.title, description: s.description, categoryId: s.categoryId, typeId: s.typeId, priority: s.priority,
  notes: s.notes, amount: s.amount, provider: s.provider, method: s.method,
  remind: s.remind, remindDays: s.remindDays, remindTime: s.remindTime,
});

/** Stored occurrences reach the end of next month; later months are projected, not saved. */
export const horizon = () => monthEnd(shiftMonth(monthOf(today()), 1));

/** Returns only the occurrences that do not exist yet. Existing records are never touched. */
export function missingItems(data: Data, to: ISODate = horizon()): Item[] {
  const have = new Set(data.items.map(i => i.id));
  const out: Item[] = [];
  // a one-time entry may have been moved to another date: it still counts as existing
  const single = new Set(data.items.filter(i => i.rec === 'none').map(i => i.seriesId));
  for (const s of data.series) {
    if (s.status !== 'active' || (s.rec.freq === 'none' && single.has(s.id))) continue;
    for (const d of occurrenceDates(s.rec, s.start, s.from, s.rec.freq === 'none' ? '9999-12-31' : to)) {
      if (!have.has(`${s.id}@${d}`)) out.push(makeItem(s, d));
    }
  }
  return out;
}

/** Stored occurrences in a date range, plus projections for dates beyond the horizon. */
export function itemsBetween(data: Data, a: ISODate, b: ISODate): (Item & { projected?: boolean })[] {
  const stored = data.items.filter(i => i.date >= a && i.date <= b && i.status !== 'deleted');
  const h = horizon();
  if (b <= h) return stored;
  const have = new Set(data.items.map(i => i.id));
  const projected: (Item & { projected: boolean })[] = [];
  for (const s of data.series) {
    if (s.status !== 'active' || s.rec.freq === 'none') continue;
    for (const d of occurrenceDates(s.rec, s.start, s.from > a ? s.from : a, b)) {
      if (d > h && !have.has(`${s.id}@${d}`)) projected.push({ ...makeItem(s, d), projected: true });
    }
  }
  return [...stored, ...projected];
}
export const itemsInMonth = (data: Data, m: Month) => itemsBetween(data, monthStart(m), monthEnd(m));

export function monthStats(data: Data, m: Month) {
  const items = itemsInMonth(data, m);
  const tasks = items.filter(i => i.kind === 'task' && i.status !== 'skipped');
  const done = tasks.filter(i => i.status === 'done').length;
  const due = tasks.filter(i => i.status === 'done' || i.date <= today()).length;
  const tx = data.tx.filter(t => monthOf(t.date) === m);
  const sum = (xs: { amount: number }[]) => xs.reduce((n, x) => n + x.amount, 0);
  const paid = (kind: string) => tx.filter(t => t.source === kind);
  return {
    total: tasks.length, done, pending: tasks.length - done, due,
    rate: due ? Math.round((done / due) * 100) : null,
    income: sum(tx.filter(t => t.type === 'income')), expenses: sum(tx.filter(t => t.type === 'expense')),
    bills: sum(paid('bill')), billsPaid: paid('bill').length, subs: sum(paid('sub')), vehicle: sum(paid('vehicle')),
    services: data.logs.filter(l => monthOf(l.date) === m).length,
  };
}

/** Monthly-equivalent cost of a recurring charge. */
export function monthlyCost(amount: number, rec: Recurrence) {
  const n = rec.interval || 1;
  switch (rec.freq) {
    case 'daily': return amount * 365 / 12;
    case 'weekly': return amount * 52 / 12;
    case 'monthly': return amount;
    case 'quarterly': return amount / 3;
    case 'yearly': return amount / 12;
    case 'custom': return rec.unit === 'day' ? amount * 365 / 12 / n : rec.unit === 'week' ? amount * 52 / 12 / n * (rec.weekdays?.length || 1)
      : rec.unit === 'year' ? amount / 12 / n : amount / n;
    default: return 0;
  }
}
