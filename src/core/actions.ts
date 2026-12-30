/** Every change to the data goes through these functions. */
import { addDays, addMonths, today } from './dates';
import { seedData, tvsPreset } from './defaults';
import { makeItem } from './engine';
import { componentRecordId, evaluateVehicle, validateOdometer, type OdometerValidation } from './maintenance';
import { getSettings } from './settings';
import { put, remove, update } from './store';
import type { Activity, Category, CategoryKind, ComponentHistoryEntry, ComponentRecord, Data, Debt, Item, Log, OdometerEntry, PucCert, Reminder, Repayment, Series, ServiceEvent, Tx, Vehicle } from './types';
import { canonicalVehicleId, canonicalVehicleKey, consolidateVehicleData, mergeServiceEvents, mergeVehicleRecords, reminderDedupKey, serviceEventDedupKey } from './vehicleConsolidate';
import { getProfileById, matchVehicleProfile } from './vehicleDb';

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

/**
 * Create or update a vehicle, strictly enforcing ONE master record per vehicle.
 * If a matching vehicle already exists (by profile, registration, or model/name),
 * merges into the existing master record instead of creating a duplicate.
 */
export function saveVehicle(v: Vehicle): { merged: boolean; vehicleId: string; name: string } {
  let result = { merged: false, vehicleId: v.id, name: v.name };
  update(d => {
    const matched = v.profileId ? getProfileById(v.profileId) : matchVehicleProfile(v.manufacturer, v.model, v.name);
    const prepared: Vehicle = {
      ...v,
      profileId: v.profileId ?? matched?.id,
      modelYear: v.modelYear ?? matched?.modelYear,
      variant: v.variant ?? matched?.variant,
      variantConfirmed: v.variantConfirmed ?? (matched ? !matched.requiresVariantConfirmation : true),
    };
    const key = canonicalVehicleKey(prepared);
    const exactById = d.vehicles.find(x => x.id === prepared.id);
    const dupByKey = d.vehicles.find(x => x.id !== prepared.id && canonicalVehicleKey(x) === key);

    if (exactById) {
      // Editing existing master record — preserve manually entered fields & merge if another dup exists
      let updated = mergeVehicleRecords(exactById, prepared, true);
      let next = put(d, 'vehicles', updated);
      if (dupByKey) {
        next = consolidateVehicleData(next);
        result = { merged: true, vehicleId: next.vehicles.find(x => canonicalVehicleKey(x) === key)?.id ?? updated.id, name: updated.name };
      } else {
        result = { merged: false, vehicleId: updated.id, name: updated.name };
      }
      return next;
    }

    if (dupByKey) {
      // Prevent duplicate: merge new data into the single existing master profile
      const merged = mergeVehicleRecords(dupByKey, prepared, false);
      const next = consolidateVehicleData(put(d, 'vehicles', merged));
      result = { merged: true, vehicleId: merged.id, name: merged.name };
      return next;
    }

    // Truly new vehicle — use canonical ID for built-in profiles
    const masterId = canonicalVehicleId(prepared) ?? prepared.id;
    const toInsert = { ...prepared, id: masterId };
    result = { merged: false, vehicleId: toInsert.id, name: toInsert.name };
    return consolidateVehicleData(put(d, 'vehicles', toInsert));
  });
  return result;
}
export const deleteVehicle = (id: string) => update(d => {
  const logs = new Set(d.logs.filter(l => l.vehicleId === id).map(l => l.id));
  const events = new Set(d.serviceEvents.filter(e => e.vehicleId === id).map(e => e.id));
  let next = remove(d, 'vehicles', v => v.id === id);
  next = remove(next, 'logs', l => l.vehicleId === id);
  next = remove(next, 'reminders', r => r.vehicleId === id);
  next = remove(next, 'odometerLogs', o => o.vehicleId === id);
  next = remove(next, 'pucCerts', p => p.vehicleId === id);
  next = remove(next, 'serviceEvents', e => e.vehicleId === id);
  next = remove(next, 'componentRecords', c => c.vehicleId === id);
  return { ...next, tx: next.tx.map(t => t.sourceId && (logs.has(t.sourceId) || events.has(t.sourceId)) ? { ...t, source: undefined, sourceId: undefined } : t) };
});

export function confirmVehicleVariant(vehicleId: string, profileId: string, variantLabel: string, brakeVariant?: string) {
  update(d => {
    const v = d.vehicles.find(x => x.id === vehicleId);
    const p = getProfileById(profileId);
    if (!v || !p) return d;
    return put(d, 'vehicles', {
      ...v,
      profileId: p.id,
      modelYear: p.modelYear,
      variant: variantLabel || p.variant,
      brakeVariant: brakeVariant ?? v.brakeVariant,
      variantConfirmed: !p.schedulePendingVerification,
    });
  });
}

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
    // Deduplicate identical log entries created on the same day/odometer/cost/type
    const dup = !existed ? d.logs.find(l =>
      l.vehicleId === log.vehicleId && l.date === log.date && l.typeId === log.typeId &&
      Math.round(l.odometer || 0) === Math.round(log.odometer || 0) && (l.cost || 0) === (log.cost || 0),
    ) : undefined;
    const targetLog: Log = dup ? {
      ...dup,
      vendor: dup.vendor || log.vendor,
      description: dup.description || log.description,
      notes: dup.notes || log.notes,
      litres: Math.max(dup.litres || 0, log.litres || 0),
    } : log;

    const linked = d.reminders.find(r => r.logId === targetLog.id)?.id;
    let next = put(existed ? reopen(d, targetLog.id) : d, 'logs', targetLog);
    const v = next.vehicles.find(x => x.id === targetLog.vehicleId);
    if (v && targetLog.odometer > v.odometer) next = put(next, 'vehicles', { ...v, odometer: targetLog.odometer });
    if (targetLog.cost > 0) {
      const type = next.categories.find(c => c.id === targetLog.typeId)?.name ?? 'Maintenance';
      next = put(next, 'tx', {
        id: `veh-${targetLog.id}`, type: 'expense', amount: targetLog.cost, date: targetLog.date, method: '',
        categoryId: 'expense-vehicle', note: `${v?.name ?? 'Vehicle'}: ${type}`, source: 'vehicle', sourceId: targetLog.id,
      });
    } else next = remove(next, 'tx', t => t.sourceId === targetLog.id);
    const r = next.reminders.find(x => x.id === (completeId || linked) && x.status === 'open' && x.typeId === targetLog.typeId && x.vehicleId === targetLog.vehicleId);
    if (r) {
      next = put(next, 'reminders', { ...r, status: 'done', doneAt: targetLog.date, logId: targetLog.id });
      if (r.everyDays || r.everyMonths || r.everyKm) {
        const following: Reminder = {
          ...r, id: uid(), prevId: r.id, status: 'open', doneAt: undefined, logId: undefined,
          dueDate: r.everyDays ? addDays(targetLog.date, r.everyDays) : r.everyMonths ? addMonths(targetLog.date, r.everyMonths) : '',
          dueKm: r.everyKm && (targetLog.odometer || v?.odometer) ? (targetLog.odometer || v!.odometer) + r.everyKm : 0,
        };
        next = put(next, 'reminders', following);
      }
    }
    return next;
  });
}
export const deleteLog = (id: string) => update(d =>
  remove(remove(reopen(d, id), 'logs', l => l.id === id), 'tx', t => t.sourceId === id));
export const saveReminder = (r: Reminder) => update(d => {
  const existed = d.reminders.some(x => x.id === r.id);
  if (!existed) {
    const key = reminderDedupKey(r);
    const dup = d.reminders.find(x => reminderDedupKey(x) === key);
    if (dup) return put(d, 'reminders', { ...dup, notes: r.notes || dup.notes });
  }
  return put(d, 'reminders', r);
});
export const deleteReminder = (id: string) => update(d => remove(d, 'reminders', r => r.id === id));

export function saveOdometer(entry: OdometerEntry): number {
  let triggered = 0;
  update(d => {
    const dup = d.odometerLogs.find(o => o.id !== entry.id && o.vehicleId === entry.vehicleId && o.date === entry.date && Math.round(o.odometer) === Math.round(entry.odometer));
    const target: OdometerEntry = dup ? { ...dup, notes: entry.notes || dup.notes } : entry;
    let next = put(d, 'odometerLogs', target);
    const v = next.vehicles.find(x => x.id === target.vehicleId);
    const newOdo = v ? Math.max(v.odometer, target.odometer) : target.odometer;
    if (v && target.odometer > v.odometer) next = put(next, 'vehicles', { ...v, odometer: target.odometer });
    const veh = next.vehicles.find(x => x.id === target.vehicleId);
    const smartCount = veh ? evaluateVehicle(veh, next, getSettings().maintThresholds).alerts.length : 0;
    const remCount = next.reminders.filter(r => r.vehicleId === target.vehicleId && r.status === 'open' && r.dueKm > 0 && r.dueKm - newOdo <= 500).length;
    triggered = smartCount + remCount;
    return next;
  });
  return triggered;
}
export const deleteOdometer = (id: string) => update(d => remove(d, 'odometerLogs', o => o.id === id));

/** Validated odometer update with backward rejection, suspicious jump check, and explicit correction support. */
export function updateOdometerReading(
  vehicleId: string,
  newKm: number,
  date: string,
  notes = '',
  opts?: { allowCorrection?: boolean; existingEntryId?: string },
): { validation: OdometerValidation; triggered: number } {
  let validation: OdometerValidation = { ok: false, kind: 'invalid', delta: 0, message: 'Vehicle not found.' };
  let triggered = 0;
  update(d => {
    const v = d.vehicles.find(x => x.id === vehicleId);
    if (!v) return d;
    validation = validateOdometer(v, newKm, date, d, { allowCorrection: opts?.allowCorrection });
    if (!validation.ok) return d;
    if (validation.kind === 'suspicious' && !opts?.allowCorrection) return d;

    const rounded = Math.round(newKm);
    const dup = !opts?.existingEntryId
      ? d.odometerLogs.find(o => o.vehicleId === vehicleId && o.date === date && Math.round(o.odometer) === rounded)
      : undefined;

    const entry: OdometerEntry = {
      id: opts?.existingEntryId ?? dup?.id ?? uid(),
      vehicleId,
      date,
      odometer: rounded,
      notes: opts?.allowCorrection && validation.delta < 0
        ? (notes ? `${notes} (corrected)` : `Corrected from ${v.odometer.toLocaleString('en-IN')} km`)
        : (notes || dup?.notes || ''),
    };
    let next = put(d, 'odometerLogs', entry);
    const updatedOdo = opts?.allowCorrection ? rounded : Math.max(v.odometer || 0, rounded);
    next = put(next, 'vehicles', { ...v, odometer: updatedOdo });
    const evalRes = evaluateVehicle(next.vehicles.find(x => x.id === vehicleId)!, next, getSettings().maintThresholds);
    triggered = evalRes.alerts.length;
    return next;
  });
  return { validation, triggered };
}

/** Rebuild a vehicle's lastServiceDate/Odometer and componentRecords cleanly from permanent serviceEvents. */
function recomputeComponentRecord(d: Data, vehicleId: string, componentId: string, preserveDeferral?: ComponentRecord): ComponentRecord | null {
  const id = componentRecordId(vehicleId, componentId);
  const events = d.serviceEvents
    .filter(e => e.vehicleId === vehicleId && e.completedComponents.includes(componentId))
    .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);

  const history: ComponentHistoryEntry[] = events.map(e => ({
    date: e.date,
    odometer: e.odometer,
    action: e.componentActions?.[componentId] ?? 'serviced',
    eventId: e.id,
    cost: e.cost || undefined,
    notes: e.notes || e.otherWork || undefined,
  }));

  if (!history.length && !preserveDeferral?.deferredUntilDate && preserveDeferral?.deferredUntilKm == null) {
    return null;
  }
  const latest = history[0];
  return {
    id,
    vehicleId,
    componentId,
    lastOdometer: latest ? latest.odometer : null,
    lastDate: latest ? latest.date : '',
    deferredUntilDate: preserveDeferral?.deferredUntilDate,
    deferredUntilKm: preserveDeferral?.deferredUntilKm,
    history,
  };
}

/**
 * Record a permanent service event.
 * IMPORTANT: A general service NEVER resets all components automatically —
 * only the component IDs explicitly included in `completedComponents` are updated.
 */
export function recordServiceEvent(event: ServiceEvent) {
  update(d => {
    const v = d.vehicles.find(x => x.id === event.vehicleId);
    if (!v) return d;

    // Prevent duplicate service events: merge/append into existing matching event instead of creating another
    const existed = d.serviceEvents.some(e => e.id === event.id);
    const dupKey = serviceEventDedupKey(event);
    const dup = !existed ? d.serviceEvents.find(e => serviceEventDedupKey(e) === dupKey) : undefined;
    const targetEvent = dup ? mergeServiceEvents(dup, event) : event;
    let next = put(d, 'serviceEvents', targetEvent);

    // Update vehicle odometer only forward (unless user manually corrects via odometer dialog)
    const nextOdo = Math.max(v.odometer || 0, targetEvent.odometer || 0);
    const allGeneral = next.serviceEvents
      .filter(e => e.vehicleId === v.id && e.generalServiceCompleted)
      .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
    const latestGen = allGeneral[0];
    next = put(next, 'vehicles', {
      ...v,
      odometer: nextOdo,
      lastServiceDate: latestGen ? latestGen.date : v.lastServiceDate,
      lastServiceOdometer: latestGen ? latestGen.odometer : v.lastServiceOdometer,
    });

    // Clear deferrals & update ONLY confirmed completedComponents
    const prevEvent = dup ?? d.serviceEvents.find(e => e.id === targetEvent.id);
    const touchedIds = new Set<string>([...(prevEvent?.completedComponents ?? []), ...targetEvent.completedComponents]);
    for (const cid of touchedIds) {
      const rid = componentRecordId(v.id, cid);
      const existingRec = next.componentRecords.find(r => r.id === rid);
      const isNowDone = targetEvent.completedComponents.includes(cid);
      const preserve = existingRec && !isNowDone ? existingRec : undefined;
      const rebuilt = recomputeComponentRecord(next, v.id, cid, preserve);
      if (rebuilt) next = put(next, 'componentRecords', rebuilt);
      else next = remove(next, 'componentRecords', r => r.id === rid);
    }

    // Link service cost to Finance expense ledger
    if (targetEvent.cost > 0) {
      const summary = targetEvent.generalServiceCompleted
        ? (targetEvent.serviceMilestoneLabel || 'Scheduled service')
        : (targetEvent.otherWork || `${targetEvent.completedComponents.length} item${targetEvent.completedComponents.length === 1 ? '' : 's'} serviced`);
      next = put(next, 'tx', {
        id: `svc-${targetEvent.id}`,
        type: 'expense',
        amount: targetEvent.cost,
        date: targetEvent.date,
        method: '',
        categoryId: 'expense-vehicle',
        note: `${v.name}: ${summary}`,
        source: 'vehicle',
        sourceId: targetEvent.id,
      });
    } else {
      next = remove(next, 'tx', t => t.sourceId === targetEvent.id);
    }
    return next;
  });
}

export function deleteServiceEvent(id: string) {
  update(d => {
    const ev = d.serviceEvents.find(e => e.id === id);
    if (!ev) return d;
    let next = remove(d, 'serviceEvents', e => e.id === id);
    next = remove(next, 'tx', t => t.sourceId === id);

    // Recompute affected component records from remaining history
    for (const cid of ev.completedComponents) {
      const rid = componentRecordId(ev.vehicleId, cid);
      const existing = next.componentRecords.find(r => r.id === rid);
      const rebuilt = recomputeComponentRecord(next, ev.vehicleId, cid, existing);
      if (rebuilt) next = put(next, 'componentRecords', rebuilt);
      else next = remove(next, 'componentRecords', r => r.id === rid);
    }

    // Recompute vehicle lastServiceDate/Odometer
    const v = next.vehicles.find(x => x.id === ev.vehicleId);
    if (v) {
      const latestGen = next.serviceEvents
        .filter(e => e.vehicleId === v.id && e.generalServiceCompleted)
        .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer)[0];
      next = put(next, 'vehicles', {
        ...v,
        lastServiceDate: latestGen?.date,
        lastServiceOdometer: latestGen?.odometer,
      });
    }
    return next;
  });
}

/** Quick independent completion of a single component (e.g., 500 km chain lube or rear tyre replacement). */
export function recordComponentAction(
  vehicleId: string,
  componentId: string,
  label: string,
  action: string,
  date: string,
  odometer: number,
  cost = 0,
  notes = '',
  serviceCenter = '',
) {
  recordServiceEvent({
    id: uid(),
    vehicleId,
    date,
    odometer: Math.round(odometer),
    serviceCenter,
    generalServiceCompleted: false,
    completedComponents: [componentId],
    componentActions: { [componentId]: action },
    otherWork: `${label} (${action})`,
    cost,
    notes,
  });
}

/** Defer a component alert without marking it completed/replaced. */
export function deferComponent(vehicleId: string, componentId: string, untilDate?: string, untilKm?: number | null) {
  update(d => {
    const rid = componentRecordId(vehicleId, componentId);
    const existing = d.componentRecords.find(r => r.id === rid);
    const rec: ComponentRecord = existing
      ? { ...existing, deferredUntilDate: untilDate || undefined, deferredUntilKm: untilKm ?? null }
      : { id: rid, vehicleId, componentId, lastOdometer: null, lastDate: '', deferredUntilDate: untilDate || undefined, deferredUntilKm: untilKm ?? null, history: [] };
    return put(d, 'componentRecords', rec);
  });
}

export function clearComponentDeferral(vehicleId: string, componentId: string) {
  deferComponent(vehicleId, componentId, undefined, null);
}

export function loadTvsPreset() {
  update(d => {
    const seed = seedData();
    const existingCats = new Set(d.categories.map(c => c.id));
    const missingCats = seed.categories.filter(c => c.kind === 'service' && !existingCats.has(c.id));
    let next = missingCats.length ? put(d, 'categories', ...missingCats) : d;
    const { vehicles } = tvsPreset();

    // Merge manufacturer profiles into existing master records; NEVER create duplicate Apache or Jupiter profiles
    for (const preset of vehicles) {
      const key = canonicalVehicleKey(preset);
      const existing = next.vehicles.find(v => canonicalVehicleKey(v) === key);
      if (existing) {
        next = put(next, 'vehicles', mergeVehicleRecords(existing, preset, false));
      } else {
        next = put(next, 'vehicles', preset);
      }
    }
    return consolidateVehicleData(next);
  });
}

export const savePuc = (p: PucCert) => update(d => {
  const normCert = p.certNumber.toUpperCase().replace(/[^A-Z0-9]+/g, '');
  const dup = d.pucCerts.find(x => x.id !== p.id && x.vehicleId === p.vehicleId && x.certNumber.toUpperCase().replace(/[^A-Z0-9]+/g, '') === normCert);
  if (dup) {
    return put(d, 'pucCerts', {
      ...dup,
      ...p,
      id: dup.id,
      fileData: p.fileData || dup.fileData,
      fileName: p.fileName || dup.fileName,
      notes: p.notes || dup.notes,
    });
  }
  return put(d, 'pucCerts', p);
});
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
