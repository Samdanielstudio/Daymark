/** Backup format, validation and restore. */
import { isDate } from './dates';
import { saveSnapshot } from './db';
import { emptyData, SCHEMA_VERSION, TABLES, type Data } from './types';
import { generate, getData, update } from './store';
import { consolidateVehicleData } from './vehicleConsolidate';

export const makeBackup = (settings: object, data: Data = getData()) =>
  JSON.stringify({ app: 'life-os', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), settings, data }, null, 2);

/** Add a step here whenever SCHEMA_VERSION rises: migrations[1] turns v1 data into v2. */
const migrations: Record<number, (d: any) => any> = {
  1: (d: any) => ({
    ...d,
    odometerLogs: d.odometerLogs ?? [],
    pucCerts: d.pucCerts ?? [],
    debts: d.debts ?? [],
    repayments: d.repayments ?? [],
  }),
  2: (d: any) => ({
    ...d,
    serviceEvents: d.serviceEvents ?? [],
    componentRecords: d.componentRecords ?? [],
  }),
};

type Check = 'str' | 'num' | 'date' | 'date?' | 'bool' | 'obj' | string[];
const DETAILS: Record<string, Check> = { title: 'str', categoryId: 'str', priority: ['low', 'medium', 'high'], amount: 'num', description: 'str', notes: 'str' };
const SHAPE: Record<keyof Data, Record<string, Check>> = {
  categories: { kind: ['task', 'type', 'expense', 'income', 'service'], name: 'str', order: 'num' },
  activities: { categoryId: 'str', name: 'str' },
  series: { ...DETAILS, kind: ['task', 'bill', 'sub'], start: 'date', from: 'date', rec: 'obj', status: ['active', 'paused', 'cancelled'] },
  items: { ...DETAILS, kind: ['task', 'bill', 'sub'], seriesId: 'str', date: 'date', status: ['pending', 'done', 'skipped', 'deleted'] },
  tx: { type: ['income', 'expense'], amount: 'num', date: 'date', categoryId: 'str', note: 'str' },
  vehicles: { name: 'str', reg: 'str', odometer: 'num', purchaseDate: 'date?' },
  logs: { vehicleId: 'str', typeId: 'str', date: 'date', cost: 'num', odometer: 'num' },
  reminders: { vehicleId: 'str', typeId: 'str', dueDate: 'date?', dueKm: 'num', status: ['open', 'done'] },
  odometerLogs: { vehicleId: 'str', date: 'date', odometer: 'num' },
  pucCerts: { vehicleId: 'str', certNumber: 'str', issueDate: 'date', expiryDate: 'date' },
  debts: {
    name: 'str', lender: 'str', originalAmount: 'num', currentBalance: 'num', interestRate: 'num',
    interestType: ['interest-bearing', 'interest-free'], category: ['personal', 'bank', 'family', 'other'],
    borrowingDate: 'date', startDate: 'date', monthlyAmount: 'num', nextDueDate: 'date', status: ['active', 'paid'],
  },
  repayments: { debtId: 'str', date: 'date', amount: 'num', principal: 'num', interest: 'num' },
  serviceEvents: { vehicleId: 'str', date: 'date', odometer: 'num', serviceCenter: 'str', generalServiceCompleted: 'bool', cost: 'num', notes: 'str' },
  componentRecords: { vehicleId: 'str', componentId: 'str', lastDate: 'date?' },
};
const ok = (v: unknown, c: Check) => Array.isArray(c) ? c.includes(v as string)
  : c === 'str' ? typeof v === 'string' : c === 'num' ? Number.isFinite(v) : c === 'bool' ? typeof v === 'boolean'
  : c === 'date' ? isDate(v) : c === 'date?' ? v === '' || isDate(v) : !!v && typeof v === 'object';

export interface Parsed { data: Data; exportedAt: string; settings: Record<string, unknown> }
/** Throws an Error with a readable message if the file is not a usable backup. Nothing is written. */
export function parseBackup(text: string): Parsed {
  let j: any;
  try { j = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!j || j.app !== 'life-os' || typeof j.data !== 'object' || !j.data) throw new Error('This is not a Daymark backup file.');
  let v = Number(j.schemaVersion);
  if (!Number.isInteger(v) || v < 1) throw new Error('The backup has no readable version number.');
  if (v > SCHEMA_VERSION) throw new Error('This backup was made by a newer version of Daymark. Update the app first.');
  let raw = j.data;
  for (; v < SCHEMA_VERSION; v++) raw = migrations[v](raw);
  const data = emptyData() as any;
  for (const t of TABLES) {
    const rows = raw[t];
    if (!Array.isArray(rows)) throw new Error(`The backup is missing its "${t}" list.`);
    const seen = new Set<string>();
    rows.forEach((r: any, i: number) => {
      const bad = !r || typeof r.id !== 'string' || !r.id ? 'id'
        : Object.entries(SHAPE[t]).find(([k, c]) => !ok(r[k], c))?.[0];
      if (bad) throw new Error(`Record ${i + 1} in "${t}" has a missing or invalid "${bad}". Nothing was imported.`);
      if (seen.has(r.id)) throw new Error(`"${t}" contains the same id twice. Nothing was imported.`);
      seen.add(r.id);
    });
    if (t === 'series' && rows.some((r: any) => typeof r.rec.freq !== 'string')) throw new Error('A repeating item has no schedule. Nothing was imported.');
    data[t] = rows;
  }
  return { data, exportedAt: String(j.exportedAt || ''), settings: typeof j.settings === 'object' && j.settings ? j.settings : {} };
}

export async function snapshot(label: string) {
  try { await saveSnapshot({ id: String(Date.now()), label, at: new Date().toISOString(), data: getData() }); } catch { /* storage unavailable */ }
}

/** replace: the backup becomes the data. merge: add what is missing, keep your current versions. */
export async function restore(incoming: Data, mode: 'replace' | 'merge') {
  await snapshot(mode === 'replace' ? 'Before replacing data' : 'Before merging a backup');
  update(d => {
    if (mode === 'replace') return consolidateVehicleData({ ...incoming });
    const out = { ...d } as any;
    for (const t of TABLES) {
      const have = new Set((d[t] as any[]).map(x => x.id));
      out[t] = [...(d[t] as any[]), ...(incoming[t] as any[]).filter(x => !have.has(x.id))];
    }
    return consolidateVehicleData(out);
  });
  generate();
}
