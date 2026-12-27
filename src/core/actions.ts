/** Every change to the data goes through these functions. */
import { addDays, addMonths, today } from './dates';
import { seedData, tvsPreset } from './defaults';
import { makeItem } from './engine';
import { put, remove, update } from './store';
import type { Activity, Category, CategoryKind, Data, Debt, Item, Log, OdometerEntry, PucCert, Reminder, Repayment, Series, Tx, Vehicle } from './types';

export const uid = () => (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

export const blankDetails = () => ({
  title: '', description: '', categoryId: '', typeId: '', priority: 'medium' as const, notes: '',
  amount: 0, provider: '', method: '', remind: false, remindDays: 0, remindTime: '09:00',
});

const openFuture = (i: Item, seriesId: string, t: string) => i.seriesId === seriesId && i.status === 'pending' && i.date >= t && !i.custom;

/** Create or edit a series. Past and completed occurrences are left exactly as they were. */
export function saveSeries(s: Series) {
  update(d => {
    const old = d.series.find(x => x.id === s.id);
    const t = today();
    if (!old) return put(d, 'series', { ...s, from: s.start });
    if (s.rec.freq === 'none' && old.rec.freq === 'none') {
      const item = d.items.find(i => i.seriesId === s.id);
      const next = put(d, 'series', { ...s, from: s.start });
      if (!item) return next;
      const moved = { ...makeItem(s, s.start), id: item.id, status: item.status, doneAt: item.doneAt, paidOn: item.paidOn, paidAmount: item.paidAmount };
      return put(next, 'items', moved);
    }
    const changedStart = s.start !== old.start;
    const from = s.rec.freq === 'none' ? s.start : old.rec.freq === 'none' ? (s.start > t ? s.start : t)
      : changedStart && s.start > t ? s.start : t;
    let next = remove(d, 'items', i => openFuture(i, s.id, t) || (old.rec.freq === 'none' && i.seriesId === s.id && i.status === 'pending'));
    // if paused, keep "from" at today so resuming does not back-fill the paused period
    next = put(next, 'series', { ...s, from });
    return next;
  });
}

/** Pause, cancel or resume. Unpaid past dues stay; future ones are removed or recreated. */
export function setSeriesStatus(id: string, status: Series['status']) {
  update(d => {
    const s = d.series.find(x => x.id === id);
    if (!s || s.status === status) return d;
    const t = today();
    // individually edited entries go too when a plan is paused or cancelled
    const next = status === 'active' ? d : remove(d, 'items', i => i.seriesId === id && i.status === 'pending' && i.date >= t);
    return put(next, 'series', { ...s, status, from: status === 'active' ? (s.start > t ? s.start : t) : s.from });
  });
}

/** Stop repeating (history kept) or erase the series with all its history. */
export function deleteSeries(id: string, keepHistory: boolean) {
  update(d => {
    const t = today();
    const gone = (i: Item) => i.seriesId === id && (!keepHistory || (i.status === 'pending' && i.date >= t));
    const ids = new Set(d.items.filter(gone).map(i => i.id));
    let next = remove(d, 'items', gone);
    next = remove(next, 'series', x => x.id === id);
    // payments stay in the ledger as ordinary expenses
    if (!keepHistory) next = { ...next, tx: next.tx.map(x => x.sourceId && ids.has(x.sourceId) ? { ...x, source: undefined, sourceId: undefined } : x) };
    return next;
  });
}

const stored = (d: Data, item: Item): Item => {
  const found = d.items.find(i => i.id === item.id);
  if (found) return found;
  const { projected: _p, ...clean } = item as Item & { projected?: boolean };
  return clean;
};

export function saveItem(item: Item) { update(d => put(d, 'items', { ...item, custom: true })); }
export function deleteItem(item: Item) {
  update(d => {
    const x = stored(d, item);
    // a "deleted" marker stops the generator recreating this date
    return put(remove(d, 'tx', t => t.sourceId === x.id), 'items', { ...x, status: 'deleted' });
  });
}
export function setItemStatus(item: Item, status: Item['status']) {
  update(d => {
    const x = stored(d, item);
    const base = remove(d, 'tx', t => t.sourceId === x.id);
    return put(base, 'items', { ...x, status, doneAt: status === 'done' ? new Date().toISOString() : undefined, paidOn: undefined, paidAmount: undefined });
  });
}
export const toggleDone = (i: Item) => setItemStatus(i, i.status === 'done' ? 'pending' : 'done');

export function payItem(item: Item, amount: number, paidOn: string, method: string) {
  update(d => {
    const x = item.custom ? { ...stored(d, item), ...item } : stored(d, item);
    const paid: Item = { ...x, status: 'done', doneAt: new Date().toISOString(), paidOn, paidAmount: amount, method };
    const tx: Tx = {
      id: `pay-${x.id}`, type: 'expense', amount, date: paidOn, method, note: x.title,
      categoryId: x.categoryId, source: x.kind === 'sub' ? 'sub' : 'bill', sourceId: x.id,
    };
    return put(put(d, 'items', paid), 'tx', tx);
  });
}

export const saveTx = (t: Tx) => update(d => {
  let next = put(d, 'tx', t);
  const item = t.sourceId ? d.items.find(i => i.id === t.sourceId) : undefined;
  if (item) next = put(next, 'items', { ...item, paidAmount: t.amount, paidOn: t.date, method: t.method });
  const log = t.sourceId ? d.logs.find(l => l.id === t.sourceId) : undefined;
  if (log) next = put(next, 'logs', { ...log, cost: t.amount, date: t.date });
  return next;
});
export const deleteTx = (t: Tx) => update(d => {
  let next = remove(d, 'tx', x => x.id === t.id);
  const item = d.items.find(i => i.id === t.sourceId);
  if (item) next = put(next, 'items', { ...item, status: 'pending', doneAt: undefined, paidOn: undefined, paidAmount: undefined });
  const log = d.logs.find(l => l.id === t.sourceId);
  if (log) next = put(next, 'logs', { ...log, cost: 0 });
  return next;
});

export const saveCategory = (c: Category) => update(d => put(d, 'categories', c));
export function addCategory(kind: CategoryKind, name: string) {
  const id = uid();
  update(d => put(d, 'categories', { id, kind, name, order: d.categories.filter(c => c.kind === kind).length }));
  return id;
}
/** Categories are archived, so old records keep their names. */
export const deleteCategory = (c: Category) => update(d =>
  put(remove(d, 'activities', a => a.categoryId === c.id), 'categories', { ...c, archived: true }));
export const saveActivity = (a: Activity) => update(d => put(d, 'activities', a));
export const deleteActivity = (id: string) => update(d => remove(d, 'activities', a => a.id === id));

export const saveVehicle = (v: Vehicle) => update(d => put(d, 'vehicles', v));
export const deleteVehicle = (id: string) => update(d => {
  const logs = new Set(d.logs.filter(l => l.vehicleId === id).map(l => l.id));
  let next = remove(d, 'vehicles', v => v.id === id);
  next = remove(next, 'logs', l => l.vehicleId === id);
  next = remove(next, 'reminders', r => r.vehicleId === id);
  next = remove(next, 'odometerLogs', o => o.vehicleId === id);
  next = remove(next, 'pucCerts', p => p.vehicleId === id);
  return { ...next, tx: next.tx.map(t => t.sourceId && logs.has(t.sourceId) ? { ...t, source: undefined, sourceId: undefined } : t) };
});

/** Undo the effect a log had on reminders (used on delete and before re-applying an edit). */
function reopen(d: Data, logId: string): Data {
  const closed = d.reminders.filter(r => r.logId === logId);
  let next = d;
  for (const r of closed) {
    next = remove(next, 'reminders', x => x.prevId === r.id && x.status === 'open');
    next = put(next, 'reminders', { ...r, status: 'open', doneAt: undefined, logId: undefined });
  }
  return next;
}

export function saveLog(log: Log, completeId?: string) {
  update(d => {
    const existed = d.logs.some(l => l.id === log.id);
    const linked = d.reminders.find(r => r.logId === log.id)?.id;
    let next = put(existed ? reopen(d, log.id) : d, 'logs', log);
    const v = next.vehicles.find(x => x.id === log.vehicleId);
    if (v && log.odometer > v.odometer) next = put(next, 'vehicles', { ...v, odometer: log.odometer });
    if (log.cost > 0) {
      const type = next.categories.find(c => c.id === log.typeId)?.name ?? 'Maintenance';
      next = put(next, 'tx', {
        id: `veh-${log.id}`, type: 'expense', amount: log.cost, date: log.date, method: '',
        categoryId: 'expense-vehicle', note: `${v?.name ?? 'Vehicle'}: ${type}`, source: 'vehicle', sourceId: log.id,
      });
    } else next = remove(next, 'tx', t => t.sourceId === log.id);
    const r = next.reminders.find(x => x.id === (completeId || linked) && x.status === 'open' && x.typeId === log.typeId && x.vehicleId === log.vehicleId);
    if (r) {
      next = put(next, 'reminders', { ...r, status: 'done', doneAt: log.date, logId: log.id });
      if (r.everyDays || r.everyMonths || r.everyKm) {
        const following: Reminder = {
          ...r, id: uid(), prevId: r.id, status: 'open', doneAt: undefined, logId: undefined,
          dueDate: r.everyDays ? addDays(log.date, r.everyDays) : r.everyMonths ? addMonths(log.date, r.everyMonths) : '',
          dueKm: r.everyKm && (log.odometer || v?.odometer) ? (log.odometer || v!.odometer) + r.everyKm : 0,
        };
        next = put(next, 'reminders', following);
      }
    }
    return next;
  });
}
export const deleteLog = (id: string) => update(d =>
  remove(remove(reopen(d, id), 'logs', l => l.id === id), 'tx', t => t.sourceId === id));
export const saveReminder = (r: Reminder) => update(d => put(d, 'reminders', r));
export const deleteReminder = (id: string) => update(d => remove(d, 'reminders', r => r.id === id));

export function saveOdometer(entry: OdometerEntry): number {
  let triggered = 0;
  update(d => {
    let next = put(d, 'odometerLogs', entry);
    const v = next.vehicles.find(x => x.id === entry.vehicleId);
    const newOdo = v ? Math.max(v.odometer, entry.odometer) : entry.odometer;
    if (v && entry.odometer > v.odometer) next = put(next, 'vehicles', { ...v, odometer: entry.odometer });
    triggered = next.reminders.filter(r => r.vehicleId === entry.vehicleId && r.status === 'open' && r.dueKm > 0 && r.dueKm - newOdo <= 500).length;
    return next;
  });
  return triggered;
}
export const deleteOdometer = (id: string) => update(d => remove(d, 'odometerLogs', o => o.id === id));

export function loadTvsPreset() {
  update(d => {
    const seed = seedData();
    const existingCats = new Set(d.categories.map(c => c.id));
    const missingCats = seed.categories.filter(c => c.kind === 'service' && !existingCats.has(c.id));
    let next = missingCats.length ? put(d, 'categories', ...missingCats) : d;
    const { vehicles, reminders } = tvsPreset();
    const existingVeh = new Set(next.vehicles.map(v => v.id));
    const addVeh = vehicles.filter(v => !existingVeh.has(v.id));
    if (addVeh.length) next = put(next, 'vehicles', ...addVeh);
    const existingRem = new Set(next.reminders.map(r => r.id));
    const addRem = reminders.filter(r => !existingRem.has(r.id));
    if (addRem.length) next = put(next, 'reminders', ...addRem);
    return next;
  });
}

export const savePuc = (p: PucCert) => update(d => put(d, 'pucCerts', p));
export const deletePuc = (id: string) => update(d => remove(d, 'pucCerts', p => p.id === id));

export const saveDebt = (debt: Debt) => update(d => put(d, 'debts', debt));
export function deleteDebt(id: string) {
  update(d => remove(remove(d, 'debts', x => x.id === id), 'repayments', r => r.debtId === id));
}

function applyDebtBalance(d: Data, debtId: string): Data {
  const debt = d.debts.find(x => x.id === debtId);
  if (!debt) return d;
  const paidPrincipal = d.repayments.filter(r => r.debtId === debtId).reduce((sum, r) => sum + (debt.interestType === 'interest-free' ? r.amount : r.principal), 0);
  const currentBalance = Math.max(0, Number((debt.originalAmount - paidPrincipal).toFixed(2)));
  const status = currentBalance <= 0 ? 'paid' : 'active';
  return put(d, 'debts', { ...debt, currentBalance, status });
}

export function saveRepayment(rep: Repayment) {
  update(d => {
    let next = put(d, 'repayments', rep);
    next = applyDebtBalance(next, rep.debtId);
    const debt = next.debts.find(x => x.id === rep.debtId);
    if (debt && debt.status === 'active' && debt.nextDueDate && rep.date >= debt.nextDueDate) {
      next = put(next, 'debts', { ...debt, nextDueDate: addMonths(debt.nextDueDate, 1) });
    }
    return next;
  });
}

export function deleteRepayment(id: string) {
  update(d => {
    const rep = d.repayments.find(r => r.id === id);
    let next = remove(d, 'repayments', r => r.id === id);
    if (rep) next = applyDebtBalance(next, rep.debtId);
    return next;
  });
}
