/**
 * Single Master Record Enforcement & Deduplication.
 * Guarantee: One vehicle = One master profile = One consolidated maintenance database = One maintenance history.
 *
 * Pure module — no UI imports. Safe to call on init, save, preset load, backup restore, and cloud sync.
 */
import type { ComponentHistoryEntry, ComponentRecord, Data, Log, OdometerEntry, PucCert, Reminder, ServiceEvent, Vehicle } from './types';
import { getProfileById, matchVehicleProfile } from './vehicleDb';

const norm = (s?: string) => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const regKey = (s?: string) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '');

/** Preferred master IDs for built-in profiles so preset & manual entries always collapse to one ID. */
const CANONICAL_IDS: Record<string, string> = {
  'profile:tvs-apache-rtr-160-4v': 'veh-tvs-apache',
  'profile:tvs-jupiter': 'veh-tvs-jupiter',
};

/**
 * Derive a single stable identity key for any vehicle regardless of whether it came from
 * manufacturer defaults, manual user entry, backup import, or cloud sync.
 * NOTE: Jupiter 110 and Jupiter 125 intentionally map to the same vehicle master slot
 * (`profile:tvs-jupiter`) so the user never gets duplicate Jupiter cards — variant is
 * tracked on the master record and never silently mixes 110 & 125 schedules.
 */
export function canonicalVehicleKey(v: Partial<Vehicle>): string {
  const pid = v.profileId ?? matchVehicleProfile(v.manufacturer, v.model, v.name)?.id;
  if (pid === 'tvs-apache-rtr-160-4v-2025') return 'profile:tvs-apache-rtr-160-4v';
  if (pid === 'tvs-jupiter-110-2026' || pid === 'tvs-jupiter-125') return 'profile:tvs-jupiter';
  if (pid) return `profile:${pid}`;

  const reg = regKey(v.reg);
  if (reg.length >= 5) return `reg:${reg}`;

  const m = norm(v.manufacturer);
  const mod = norm(v.model);
  const n = norm(v.name);
  if (m && mod) return `model:${m}:${mod}`;
  return `name:${n || v.id || 'vehicle'}`;
}

export function canonicalVehicleId(v: Partial<Vehicle>): string | undefined {
  return CANONICAL_IDS[canonicalVehicleKey(v)];
}

/** Legacy auto-seeded reminder IDs from pre-v3 Daymark that now duplicate the backend maintenance engine. */
const LEGACY_PRESET_REMINDER_IDS = new Set([
  'rem-jup-gen', 'rem-jup-oil', 'rem-jup-air', 'rem-jup-spark', 'rem-jup-trans', 'rem-jup-cvt', 'rem-jup-weekly', 'rem-jup-monthly',
  'rem-apa-chain', 'rem-apa-gen', 'rem-apa-oil', 'rem-apa-air', 'rem-apa-spark', 'rem-apa-weekly', 'rem-apa-monthly',
]);

/** Merge two notes strings without duplicating identical text. */
function mergeNotes(a?: string, b?: string): string {
  const x = (a ?? '').trim();
  const y = (b ?? '').trim();
  if (!x) return y;
  if (!y || x === y || x.includes(y)) return x;
  if (y.includes(x)) return y;
  return `${x} | ${y}`;
}

/** Merge two records for the SAME vehicle, preserving all manually entered information. */
export function mergeVehicleRecords(base: Vehicle, incoming: Vehicle, preferIncomingExplicit = false): Vehicle {
  const baseProf = base.profileId ? getProfileById(base.profileId) : matchVehicleProfile(base.manufacturer, base.model, base.name);
  const incProf = incoming.profileId ? getProfileById(incoming.profileId) : matchVehicleProfile(incoming.manufacturer, incoming.model, incoming.name);

  // Never downgrade a verified Jupiter 125/110 confirmation back to unconfirmed unless explicitly edited by user
  let profileId = base.profileId || incoming.profileId || baseProf?.id || incProf?.id;
  let variantConfirmed = base.variantConfirmed ?? incoming.variantConfirmed;
  let variant = base.variant || incoming.variant;
  let modelYear = base.modelYear || incoming.modelYear;

  if (preferIncomingExplicit) {
    profileId = incoming.profileId || profileId;
    variantConfirmed = incoming.variantConfirmed ?? variantConfirmed;
    variant = incoming.variant || variant;
    modelYear = incoming.modelYear || modelYear;
  } else if (!base.variantConfirmed && incoming.variantConfirmed) {
    profileId = incoming.profileId || profileId;
    variantConfirmed = true;
    variant = incoming.variant || variant;
    modelYear = incoming.modelYear || modelYear;
  }

  // If one says Jupiter 125 explicitly and the other is unconfirmed 110, prefer the explicit 125 so 110 rules never activate silently
  if (!variantConfirmed && (base.profileId === 'tvs-jupiter-125' || incoming.profileId === 'tvs-jupiter-125')) {
    profileId = 'tvs-jupiter-125';
    variant = 'Jupiter 125 (Unverified Schedule)';
  }

  // Prefer user-filled values over blank defaults; when explicitly editing, incoming wins (except never lose higher odometer unless corrected)
  const pick = (b?: string, i?: string) => (preferIncomingExplicit ? (i ?? b ?? '') : (b?.trim() ? b : (i ?? '')));

  // Keep the latest recorded service
  const baseSvc = base.lastServiceDate || '';
  const incSvc = incoming.lastServiceDate || '';
  const useIncSvc = incSvc > baseSvc || (incSvc === baseSvc && (incoming.lastServiceOdometer ?? 0) > (base.lastServiceOdometer ?? 0));

  return {
    id: base.id,
    name: pick(base.name, incoming.name) || base.name || incoming.name,
    reg: pick(base.reg, incoming.reg),
    manufacturer: pick(base.manufacturer, incoming.manufacturer),
    model: pick(base.model, incoming.model),
    type: pick(base.type, incoming.type),
    purchaseDate: pick(base.purchaseDate, incoming.purchaseDate),
    odometer: Math.max(base.odometer || 0, incoming.odometer || 0),
    notes: preferIncomingExplicit ? (incoming.notes ?? base.notes ?? '') : mergeNotes(base.notes, incoming.notes),
    profileId,
    modelYear,
    variant,
    variantConfirmed,
    brakeVariant: pick(base.brakeVariant, incoming.brakeVariant) || undefined,
    lastServiceDate: useIncSvc ? incoming.lastServiceDate : base.lastServiceDate,
    lastServiceOdometer: useIncSvc ? incoming.lastServiceOdometer : base.lastServiceOdometer,
  };
}

/** Merge two service events referring to the same service visit. */
export function mergeServiceEvents(a: ServiceEvent, b: ServiceEvent): ServiceEvent {
  const components = [...new Set([...a.completedComponents, ...b.completedComponents])];
  const actions: Record<string, string> = { ...(a.componentActions || {}), ...(b.componentActions || {}) };
  return {
    ...a,
    serviceCenter: a.serviceCenter || b.serviceCenter,
    generalServiceCompleted: a.generalServiceCompleted || b.generalServiceCompleted,
    serviceMilestoneId: a.serviceMilestoneId || b.serviceMilestoneId,
    serviceMilestoneLabel: a.serviceMilestoneLabel || b.serviceMilestoneLabel,
    completedComponents: components,
    componentActions: Object.keys(actions).length ? actions : undefined,
    otherWork: mergeNotes(a.otherWork, b.otherWork),
    cost: Math.max(a.cost || 0, b.cost || 0),
    notes: mergeNotes(a.notes, b.notes),
  };
}

/** Key for detecting duplicate service events (same vehicle, date, odometer, and general-service/milestone). */
export function serviceEventDedupKey(e: ServiceEvent): string {
  const kind = e.generalServiceCompleted ? `gen:${e.serviceMilestoneId || 'any'}` : `comp:${norm(e.otherWork)}`;
  return `${e.vehicleId}|${e.date}|${Math.round(e.odometer || 0)}|${kind}`;
}

/** Key for detecting duplicate reminders (same vehicle, type, and schedule). */
export function reminderDedupKey(r: Reminder): string {
  return `${r.vehicleId}|${r.typeId}|${r.status}|${r.dueDate}|${r.dueKm}|${r.everyDays ?? 0}|${r.everyMonths}|${r.everyKm}`;
}

/** Key for detecting duplicate component history entries. */
function historyKey(h: ComponentHistoryEntry): string {
  return `${h.date}|${Math.round(h.odometer || 0)}|${norm(h.action)}`;
}

/** Merge two component records for the same `(vehicleId, componentId)`. */
export function mergeComponentRecords(a: ComponentRecord, b: ComponentRecord): ComponentRecord {
  const histMap = new Map<string, ComponentHistoryEntry>();
  for (const h of [...a.history, ...b.history]) {
    const k = historyKey(h);
    const prev = histMap.get(k);
    histMap.set(k, prev ? { ...prev, notes: mergeNotes(prev.notes, h.notes), cost: prev.cost ?? h.cost, eventId: prev.eventId ?? h.eventId } : h);
  }
  const history = [...histMap.values()].sort((x, y) => y.date.localeCompare(x.date) || y.odometer - x.odometer);
  const latest = history[0];
  const lastDate = latest?.date || (a.lastDate >= b.lastDate ? a.lastDate : b.lastDate);
  const lastOdometer = latest?.odometer ?? (a.lastDate > b.lastDate ? a.lastOdometer : b.lastDate > a.lastDate ? b.lastOdometer : Math.max(a.lastOdometer ?? -1, b.lastOdometer ?? -1) >= 0 ? Math.max(a.lastOdometer ?? -1, b.lastOdometer ?? -1) : null);

  const defDate = [a.deferredUntilDate, b.deferredUntilDate].filter(Boolean).sort().pop();
  const defKmVals = [a.deferredUntilKm, b.deferredUntilKm].filter((x): x is number => typeof x === 'number');
  const defKm = defKmVals.length ? Math.max(...defKmVals) : undefined;

  return {
    id: `${a.vehicleId}::${a.componentId}`,
    vehicleId: a.vehicleId,
    componentId: a.componentId,
    lastOdometer,
    lastDate,
    deferredUntilDate: defDate,
    deferredUntilKm: defKm,
    history,
  };
}

/**
 * Full consolidation pass across all vehicle-related tables.
 * Idempotent: running it twice yields the exact same data (returns `d` reference unchanged when already clean).
 */
export function consolidateVehicleData(d: Data): Data {
  if (!d.vehicles.length && !d.serviceEvents.length && !d.componentRecords.length && !d.reminders.length) return d;

  let changed = false;

  // 1. Consolidate vehicles into ONE master record per canonical key
  const groups = new Map<string, Vehicle[]>();
  for (const v of d.vehicles) {
    const key = canonicalVehicleKey(v);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(v);
  }

  const idRemap = new Map<string, string>();
  const vehicles: Vehicle[] = [];
  const dataWeight = (vid: string) =>
    d.serviceEvents.filter(e => e.vehicleId === vid).length * 10 +
    d.logs.filter(l => l.vehicleId === vid).length * 3 +
    d.odometerLogs.filter(o => o.vehicleId === vid).length * 2 +
    d.pucCerts.filter(p => p.vehicleId === vid).length * 2 +
    d.componentRecords.filter(c => c.vehicleId === vid).length;

  for (const [key, list] of groups.entries()) {
    const preferredId = CANONICAL_IDS[key];
    // Sort so preferred canonical ID (or richest manual history record) is the base master record
    const sorted = [...list].sort((a, b) => {
      const aPref = a.id === preferredId ? 1 : 0;
      const bPref = b.id === preferredId ? 1 : 0;
      if (aPref !== bPref) return bPref - aPref;
      const wDiff = dataWeight(b.id) - dataWeight(a.id);
      if (wDiff !== 0) return wDiff;
      return (b.odometer || 0) - (a.odometer || 0);
    });
    let master = sorted[0];
    if (sorted.length > 1) {
      changed = true;
      for (const dup of sorted.slice(1)) {
        master = mergeVehicleRecords(master, dup, false);
        idRemap.set(dup.id, master.id);
      }
    }
    // Ensure backend profile metadata is linked (never overwriting manual fields)
    const matched = master.profileId ? getProfileById(master.profileId) : matchVehicleProfile(master.manufacturer, master.model, master.name);
    if (matched && !master.profileId) {
      changed = true;
      master = {
        ...master,
        profileId: matched.id,
        modelYear: master.modelYear || matched.modelYear,
        variant: master.variant || matched.variant,
        variantConfirmed: master.variantConfirmed ?? !matched.requiresVariantConfirmation,
      };
    }
    vehicles.push(master);
  }

  const remapId = (id: string) => idRemap.get(id) ?? id;

  // 2. Deduplicate serviceEvents
  const evMap = new Map<string, ServiceEvent>();
  for (const raw of d.serviceEvents) {
    const vid = remapId(raw.vehicleId);
    if (vid !== raw.vehicleId) changed = true;
    const ev = vid !== raw.vehicleId ? { ...raw, vehicleId: vid } : raw;
    const k = serviceEventDedupKey(ev);
    const prev = evMap.get(k);
    if (prev) {
      changed = true;
      evMap.set(k, mergeServiceEvents(prev, ev));
    } else evMap.set(k, ev);
  }
  const serviceEvents = [...evMap.values()];

  // 3. Deduplicate componentRecords by `${vehicleId}::${componentId}`
  const crMap = new Map<string, ComponentRecord>();
  for (const raw of d.componentRecords) {
    const vid = remapId(raw.vehicleId);
    const canonicalId = `${vid}::${raw.componentId}`;
    if (vid !== raw.vehicleId || raw.id !== canonicalId) changed = true;
    const rec = { ...raw, id: canonicalId, vehicleId: vid };
    const prev = crMap.get(canonicalId);
    if (prev) {
      changed = true;
      crMap.set(canonicalId, mergeComponentRecords(prev, rec));
    } else crMap.set(canonicalId, rec);
  }
  const componentRecords = [...crMap.values()];

  // 4. Deduplicate reminders & strip uncompleted legacy pre-v3 preset reminders that duplicate engine schedules
  const remMap = new Map<string, Reminder>();
  for (const raw of d.reminders) {
    if (LEGACY_PRESET_REMINDER_IDS.has(raw.id) && raw.status === 'open' && !raw.logId) {
      changed = true;
      continue;
    }
    const vid = remapId(raw.vehicleId);
    if (vid !== raw.vehicleId) changed = true;
    const r = vid !== raw.vehicleId ? { ...raw, vehicleId: vid } : raw;
    const k = reminderDedupKey(r);
    const prev = remMap.get(k);
    if (prev) {
      changed = true;
      remMap.set(k, { ...prev, notes: mergeNotes(prev.notes, r.notes) });
    } else remMap.set(k, r);
  }
  const reminders = [...remMap.values()];

  // 5. Deduplicate odometerLogs by `(vehicleId, date, odometer)`
  const odoMap = new Map<string, OdometerEntry>();
  for (const raw of d.odometerLogs) {
    const vid = remapId(raw.vehicleId);
    if (vid !== raw.vehicleId) changed = true;
    const o = vid !== raw.vehicleId ? { ...raw, vehicleId: vid } : raw;
    const k = `${o.vehicleId}|${o.date}|${Math.round(o.odometer || 0)}`;
    const prev = odoMap.get(k);
    if (prev) {
      changed = true;
      odoMap.set(k, { ...prev, notes: mergeNotes(prev.notes, o.notes) });
    } else odoMap.set(k, o);
  }
  const odometerLogs = [...odoMap.values()];

  // 6. Deduplicate pucCerts by `(vehicleId, certNumber)`
  const pucMap = new Map<string, PucCert>();
  for (const raw of d.pucCerts) {
    const vid = remapId(raw.vehicleId);
    if (vid !== raw.vehicleId) changed = true;
    const p = vid !== raw.vehicleId ? { ...raw, vehicleId: vid } : raw;
    const k = `${p.vehicleId}|${regKey(p.certNumber)}`;
    const prev = pucMap.get(k);
    if (prev) {
      changed = true;
      pucMap.set(k, {
        ...prev,
        fileData: prev.fileData || p.fileData,
        fileName: prev.fileName || p.fileName,
        notes: mergeNotes(prev.notes, p.notes),
      });
    } else pucMap.set(k, p);
  }
  const pucCerts = [...pucMap.values()];

  // 7. Deduplicate fuel/maintenance logs by `(vehicleId, date, typeId, odometer, cost)`
  const logMap = new Map<string, Log>();
  for (const raw of d.logs) {
    const vid = remapId(raw.vehicleId);
    if (vid !== raw.vehicleId) changed = true;
    const l = vid !== raw.vehicleId ? { ...raw, vehicleId: vid } : raw;
    const k = `${l.vehicleId}|${l.date}|${l.typeId}|${Math.round(l.odometer || 0)}|${l.cost || 0}`;
    const prev = logMap.get(k);
    if (prev) {
      changed = true;
      logMap.set(k, {
        ...prev,
        vendor: prev.vendor || l.vendor,
        description: mergeNotes(prev.description, l.description),
        notes: mergeNotes(prev.notes, l.notes),
        litres: Math.max(prev.litres || 0, l.litres || 0),
      });
    } else logMap.set(k, l);
  }
  const logs = [...logMap.values()];

  if (!changed) return d;
  return { ...d, vehicles, serviceEvents, componentRecords, reminders, odometerLogs, pucCerts, logs };
}
