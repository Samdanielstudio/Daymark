/** All create/edit forms, and the "Add anything" chooser. */
import { useState } from 'react';
import { LuArrowDownLeft, LuArrowUpRight, LuBell, LuCar, LuLandmark, LuListChecks, LuReceipt, LuRepeat, LuTag, LuWrench, LuZap } from 'react-icons/lu';
import * as A from '../core/actions';
import { today, fmtDate, monthOf } from '../core/dates';
import { makeItem } from '../core/engine';
import { getSettings, money, setSettings } from '../core/settings';
import { getData, useStore } from '../core/store';
import type { CategoryKind, Data, Recurrence, Series } from '../core/types';
import { ask, useUI, type Dialog } from './context';
import { Button, FormModal, Modal, type Field } from './kit';

export const catName = (d: Data, id: string) => d.categories.find(c => c.id === id)?.name ?? 'Uncategorised';
export const cats = (d: Data, kind: CategoryKind, keep?: string) =>
  d.categories.filter(c => c.kind === kind && (!c.archived || c.id === keep)).sort((a, b) => a.order - b.order);
const options = (d: Data, kind: CategoryKind, keep?: string, none?: string): [string, string][] =>
  [...(none ? [['', none] as [string, string]] : []), ...cats(d, kind, keep).map(c => [c.id, c.name] as [string, string])];
const catField = (d: Data, key: string, label: string, kind: CategoryKind, keep?: string, none?: string): Field =>
  ({ key, label, type: 'select', half: true, options: options(d, kind, keep, none), onAdd: n => A.addCategory(kind, n) });

export const repeatLabel = (r: Recurrence) => {
  if (r.freq !== 'custom') return { none: 'One-time', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' }[r.freq];
  if (r.unit === 'week' && r.weekdays?.length) {
    const days = [...r.weekdays].sort().map(i => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]).join(', ');
    return (r.interval || 1) > 1 ? `Every ${r.interval} weeks on ${days}` : `Every ${days}`;
  }
  return `Every ${r.interval || 1} ${r.unit || 'day'}s`;
};

const num = (v: unknown) => Number(v) || 0;
const REMIND: Field[] = [
  { key: 'remind', label: 'Remind me', type: 'checkbox' },
  { key: 'remindDays', label: 'Days before', type: 'number', half: true, show: v => v.remind },
  { key: 'remindTime', label: 'Time', type: 'time', half: true, show: v => v.remind },
];
const repeatFields = (freqs: [string, string][]): Field[] => [
  { key: 'freq', label: 'Repeats', type: 'select', options: freqs, half: true },
  { key: 'interval', label: 'Every', type: 'number', half: true, show: v => v.freq === 'custom' },
  { key: 'unit', label: 'Unit', type: 'select', half: true, show: v => v.freq === 'custom', options: [['day', 'Days'], ['week', 'Weeks'], ['month', 'Months'], ['year', 'Years']] },
  { key: 'weekdays', label: 'On these days (optional)', type: 'weekdays', show: v => v.freq === 'custom' && v.unit === 'week' },
  { key: 'until', label: 'Ends on (optional)', type: 'date', half: true, show: v => v.freq !== 'none' },
];
const ALL_FREQ: [string, string][] = [['none', 'One-time'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly'], ['custom', 'Custom']];
const PRIORITY: Field = { key: 'priority', label: 'Priority', type: 'select', half: true, options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] };
const METHOD: Field = { key: 'method', label: 'Payment method', half: true, placeholder: 'UPI, card, cash…' };

function SeriesDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'series' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const s = data.series.find(x => x.id === d.id);
  const type = s?.kind ?? d.type;
  const firstCat = (k: CategoryKind, preferred: string) => cats(data, k).find(c => c.id === preferred)?.id ?? cats(data, k)[0]?.id ?? '';
  const initial: any = s ? {
    ...s, freq: s.rec.freq, interval: s.rec.interval ?? 2, unit: s.rec.unit ?? 'day', weekdays: s.rec.weekdays ?? [], until: s.rec.until ?? '',
  } : {
    ...A.blankDetails(), start: today(), freq: type === 'task' ? 'none' : 'monthly', interval: 2, unit: 'day', weekdays: [], until: '', status: 'active',
    categoryId: type === 'task' ? firstCat('task', 'task-other') : firstCat('expense', type === 'sub' ? 'expense-subscriptions' : 'expense-utilities'),
    amount: '', remind: type !== 'task', remindDays: type === 'task' ? 0 : 3, ...d.prefill,
  };
  const title: Field = { key: 'title', required: true, label: type === 'task' ? 'Task title' : type === 'bill' ? 'Bill name' : 'Subscription name' };
  const fields: Field[] = type === 'task' ? [
    title,
    catField(data, 'categoryId', 'Category', 'task', s?.categoryId),
    catField(data, 'typeId', 'Task type', 'type', s?.typeId, 'No type'),
    { key: 'start', label: 'Due date', type: 'date', required: true, half: true }, PRIORITY,
    ...repeatFields(ALL_FREQ), ...REMIND,
    { key: 'description', label: 'Description', type: 'textarea' }, { key: 'notes', label: 'Notes', type: 'textarea' },
  ] : type === 'bill' ? [
    title,
    { key: 'amount', label: 'Amount', type: 'number', required: true, half: true },
    { key: 'start', label: 'Due date', type: 'date', required: true, half: true },
    catField(data, 'categoryId', 'Expense category', 'expense', s?.categoryId), METHOD,
    ...repeatFields([...ALL_FREQ.slice(0, 1), ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly'], ['custom', 'Custom']]),
    ...REMIND, { key: 'notes', label: 'Notes', type: 'textarea' },
  ] : [
    title,
    { key: 'provider', label: 'Service provider', half: true },
    { key: 'amount', label: 'Cost per billing cycle', type: 'number', required: true, half: true },
    ...repeatFields([['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Annual'], ['weekly', 'Weekly'], ['custom', 'Custom']]),
    { key: 'start', label: 'Next payment date', type: 'date', required: true, half: true },
    { key: 'status', label: 'Status', type: 'select', half: true, options: [['active', 'Active'], ['paused', 'Paused'], ['cancelled', 'Cancelled']] },
    METHOD, catField(data, 'categoryId', 'Expense category', 'expense', s?.categoryId),
    ...REMIND, { key: 'notes', label: 'Notes', type: 'textarea' },
  ];
  // for a running subscription the editable date is the next unpaid one, not the first ever
  if (s && type === 'sub') {
    const next = data.items.filter(i => i.seriesId === s.id && i.status === 'pending' && i.date >= today()).map(i => i.date).sort()[0];
    if (next) initial.start = next;
  }
  const shownStart = initial.start;
  const save = (v: any) => {
    const { freq, interval, unit, weekdays, until, ...rest } = v;
    const rec: Recurrence = { freq, ...(freq === 'custom' ? { interval: Math.max(1, Math.floor(num(interval))), unit, weekdays: unit === 'week' ? weekdays : [] } : {}), ...(until && freq !== 'none' ? { until } : {}) };
    const series: Series = {
      ...rest, rec, id: s?.id ?? A.uid(), kind: type, title: v.title.trim(), amount: num(v.amount), remindDays: Math.floor(num(v.remindDays)),
      createdAt: s?.createdAt ?? new Date().toISOString(), from: s?.from ?? v.start,
      start: s && v.start === shownStart ? s.start : v.start,
    };
    if (s && s.status !== series.status) {
      // apply field edits first, then the status change with its own rules
      A.saveSeries({ ...series, status: s.status });
      A.setSeriesStatus(s.id, series.status);
    } else A.saveSeries(series);
    ui.toast(s ? 'Saved' : 'Added');
  };
  const label = type === 'task' ? 'task' : type === 'bill' ? 'bill' : 'subscription';
  return <FormModal title={s ? (s.rec.freq === 'none' ? `Edit ${label}` : `Edit repeating ${label}`) : `New ${label}`} fields={fields} initial={initial} onSave={save} onClose={onClose}
    before={s && s.rec.freq !== 'none' ? () => <p className="mb-4 text-xs text-muted">Changes apply from today onwards. Past and completed entries stay as they were.</p> : undefined}
    extra={s && <Button variant="danger" onClick={() => ui.confirm({
      title: `Delete “${s.title}”?`,
      body: s.rec.freq === 'none' ? `This ${label} will be removed.` : 'You can stop it from repeating and keep the history, or erase every past entry too.',
      actions: s.rec.freq === 'none'
        ? [{ label: 'Delete', danger: true, run: () => { A.deleteSeries(s.id, false); onClose(); } }]
        : [{ label: 'Stop, keep history', run: () => { A.deleteSeries(s.id, true); onClose(); } },
           { label: 'Erase with history', danger: true, run: () => { A.deleteSeries(s.id, false); onClose(); } }],
    })}>Delete</Button>} />;
}

/** One dated occurrence: change or remove just this entry. */
function ItemDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'item' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const item = data.items.find(i => i.id === d.id) ?? d.item;
  if (!item) return null;
  const series = data.series.find(s => s.id === item.seriesId);
  if (series && series.rec.freq === 'none') return <SeriesDialog d={{ kind: 'series', type: item.kind, id: series.id }} data={data} onClose={onClose} />;
  const isTask = item.kind === 'task';
  const fields: Field[] = [
    { key: 'title', label: 'Title', required: true },
    ...(isTask ? [catField(data, 'categoryId', 'Category', 'task', item.categoryId), PRIORITY] : [{ key: 'amount', label: 'Amount', type: 'number', half: true } as Field]),
    { key: 'date', label: 'Date', type: 'date', required: true, half: true },
    { key: 'status', label: 'Status', type: 'select', half: true, options: [['pending', 'Pending'], ['done', isTask ? 'Completed' : 'Paid'], ['skipped', 'Skipped']] },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ];
  const save = (v: any) => {
    const next = { ...item, ...v, amount: num(v.amount) };
    delete next.projected;
    if (!isTask && v.status !== item.status) {
      A.saveItem({ ...next, status: item.status });
      if (v.status === 'done') A.payItem(next, num(v.amount), today(), item.method);
      else A.setItemStatus(next, v.status);
    } else if (!isTask && item.status === 'done') A.payItem({ ...next, custom: true }, num(v.amount), item.paidOn ?? today(), item.method);
    else A.saveItem({ ...next, doneAt: v.status === 'done' ? item.doneAt ?? new Date().toISOString() : undefined });
    ui.toast('Saved');
  };
  return <FormModal title={`This entry · ${fmtDate(item.date)}`} fields={fields} initial={{ ...item, amount: item.paidAmount ?? item.amount }} onSave={save} onClose={onClose}
    before={() => series && <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg p-3 text-xs text-muted">
      <span>Repeats {repeatLabel(series.rec).toLowerCase()}. Edits here change this date only.</span>
      <Button onClick={() => ui.open({ kind: 'series', type: item.kind, id: series.id })}>Edit whole series</Button></div>}
    extra={<Button variant="danger" onClick={() => ask(ui, 'Delete this entry?', `“${item.title}” on ${fmtDate(item.date)} will be removed. Other dates are not affected.`, () => { A.deleteItem(item); onClose(); })}>Delete</Button>} />;
}

function PayDialog({ d, onClose }: { d: Extract<Dialog, { kind: 'pay' }>; onClose: () => void }) {
  const ui = useUI();
  const item = d.item;
  return <FormModal title={`Mark paid: ${item.title}`} saveLabel="Mark paid" onClose={onClose}
    fields={[{ key: 'amount', label: 'Amount paid', type: 'number', required: true, half: true }, { key: 'paidOn', label: 'Paid on', type: 'date', required: true, half: true }, METHOD]}
    initial={{ amount: item.amount, paidOn: today(), method: item.method }}
    onSave={(v: any) => { A.payItem(item, num(v.amount), v.paidOn, v.method); ui.toast(`Paid ${money(num(v.amount))} · added to expenses`); }} />;
}

function TxDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'tx' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const t = data.tx.find(x => x.id === d.id);
  const type = t?.type ?? d.type;
  const initial = t ?? { amount: '', date: ui.month === today().slice(0, 7) ? today() : ui.month + '-01', categoryId: cats(data, type)[0]?.id ?? '', note: '', method: '' };
  return <FormModal title={`${t ? 'Edit' : 'Add'} ${type}`} onClose={onClose} initial={initial}
    fields={[{ key: 'amount', label: 'Amount', type: 'number', required: true, half: true }, { key: 'date', label: 'Date', type: 'date', required: true, half: true },
      catField(data, 'categoryId', 'Category', type, t?.categoryId), METHOD, { key: 'note', label: 'Note' }]}
    onSave={(v: any) => {
      A.saveTx({ ...v, id: t?.id ?? A.uid(), type, amount: num(v.amount) });
      if (!t && v.date && monthOf(v.date) !== ui.month) ui.setMonth(monthOf(v.date));
      ui.toast('Saved');
    }}
    extra={t && <Button variant="danger" onClick={() => ask(ui, `Delete this ${type}?`, t.sourceId ? 'The linked bill, renewal or service record will show as unpaid.' : `${money(t.amount)} on ${fmtDate(t.date)} will be removed.`, () => { A.deleteTx(t); onClose(); })}>Delete</Button>} />;
}

function VehicleDialog({ id, data, onClose }: { id?: string; data: Data; onClose: () => void }) {
  const ui = useUI();
  const v = data.vehicles.find(x => x.id === id);
  return <FormModal title={v ? 'Edit vehicle' : 'New vehicle'} onClose={onClose}
    initial={v ?? { name: '', reg: '', manufacturer: '', model: '', type: '', purchaseDate: '', odometer: '', notes: '' }}
    fields={[
      { key: 'name', label: 'Vehicle name', required: true },
      { key: 'reg', label: 'Registration number', half: true },
      { key: 'manufacturer', label: 'Manufacturer', half: true, placeholder: 'Honda, Hyundai…' },
      { key: 'model', label: 'Model', half: true, placeholder: 'City, Activa…' },
      { key: 'type', label: 'Vehicle type', half: true, placeholder: 'Car, scooter, bike…' },
      { key: 'purchaseDate', label: 'Purchase date', type: 'date', half: true },
      { key: 'odometer', label: 'Odometer (km)', type: 'number', half: true },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ]}
    onSave={(x: any) => { A.saveVehicle({ ...x, id: v?.id ?? A.uid(), name: x.name.trim(), odometer: num(x.odometer) }); ui.toast('Vehicle saved'); ui.go('vehicles'); }}
    extra={v && <Button variant="danger" onClick={() => ask(ui, `Delete ${v.name}?`, 'Its maintenance records, odometer logs, PUC certs and reminders will be removed. Money already spent stays in Finance.', () => { A.deleteVehicle(v.id); onClose(); })}>Delete</Button>} />;
}

function NeedVehicle({ onClose }: { onClose: () => void }) {
  const ui = useUI();
  return <Modal title="Add a vehicle first" onClose={onClose} footer={<Button variant="primary" onClick={() => ui.open({ kind: 'vehicle' })}>Add vehicle</Button>}>
    <p className="text-sm text-muted">Maintenance records and reminders belong to a vehicle.</p></Modal>;
}

function LogDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'log' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const log = data.logs.find(l => l.id === d.id);
  const rem = data.reminders.find(r => r.id === d.reminderId);
  if (!data.vehicles.length) return <NeedVehicle onClose={onClose} />;
  const vehicleId = log?.vehicleId ?? rem?.vehicleId ?? d.vehicleId ?? data.vehicles[0].id;
  const initial = log ? { ...log, odometer: log.odometer || '', litres: log.litres || '', description: log.description || '' }
    : { vehicleId, typeId: rem?.typeId ?? cats(data, 'service')[0]?.id ?? '', date: today(), odometer: data.vehicles.find(v => v.id === vehicleId)?.odometer || '', cost: '', litres: '', vendor: '', description: '', notes: '' };
  const isFuel = (v: any) => catName(data, v.typeId).toLowerCase().includes('fuel');
  return <FormModal title={log ? 'Edit record' : 'Log service or fuel'} onClose={onClose} initial={initial}
    fields={[
      { key: 'vehicleId', label: 'Vehicle', type: 'select', half: true, options: data.vehicles.map(v => [v.id, v.name]) },
      catField(data, 'typeId', 'Maintenance category', 'service', log?.typeId),
      { key: 'date', label: 'Maintenance date', type: 'date', required: true, half: true },
      { key: 'odometer', label: 'Odometer reading (km)', type: 'number', half: true },
      { key: 'cost', label: 'Total cost', type: 'number', half: true, hint: 'Added to your expenses' },
      { key: 'litres', label: 'Litres', type: 'number', half: true, show: isFuel },
      { key: 'vendor', label: 'Service centre / mechanic' },
      { key: 'description', label: 'Description of work', placeholder: 'What was serviced or replaced…' },
      { key: 'notes', label: 'Notes (optional)', type: 'textarea' },
    ]}
    onSave={(v: any) => {
      const open = getData().reminders.find(r => r.status === 'open' && r.vehicleId === v.vehicleId && r.typeId === v.typeId);
      A.saveLog({ ...v, id: log?.id ?? A.uid(), odometer: num(v.odometer), cost: num(v.cost), litres: isFuel(v) ? num(v.litres) : 0 }, rem?.id ?? (log ? undefined : open?.id));
      ui.toast(!log && (rem || open) ? 'Saved · reminder completed' : 'Saved');
    }}
    extra={log && <Button variant="danger" onClick={() => ask(ui, 'Delete this record?', 'Its expense is removed too, and any reminder it completed is reopened.', () => { A.deleteLog(log.id); onClose(); })}>Delete</Button>} />;
}

function ReminderDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'reminder' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const r = data.reminders.find(x => x.id === d.id);
  if (!data.vehicles.length) return <NeedVehicle onClose={onClose} />;
  const initial = r ? { ...r, dueKm: r.dueKm || '', everyKm: r.everyKm || '', everyMonths: r.everyMonths || '', everyDays: r.everyDays || '' }
    : { vehicleId: d.vehicleId ?? data.vehicles[0].id, typeId: cats(data, 'service')[0]?.id ?? '', dueDate: '', dueKm: '', everyDays: '', everyMonths: '', everyKm: '', notes: '' };
  return <FormModal title={r ? 'Edit reminder' : 'New maintenance reminder'} onClose={onClose} initial={initial}
    before={(v: any) => !v.dueDate && !v.dueKm && <p className="mb-4 text-xs text-muted">Set a due date, a due odometer reading, or both.</p>}
    fields={(v: any) => [
      { key: 'vehicleId', label: 'Vehicle', type: 'select', half: true, options: data.vehicles.map(x => [x.id, x.name]) },
      catField(data, 'typeId', 'Type', 'service', r?.typeId),
      { key: 'dueDate', label: 'Due date', type: 'date', half: true, required: !v.dueKm }, { key: 'dueKm', label: 'Due at (km)', type: 'number', half: true },
      { key: 'everyDays', label: 'Then every (days)', type: 'number', half: true }, { key: 'everyMonths', label: 'Then every (months)', type: 'number', half: true },
      { key: 'everyKm', label: 'Then every (km)', type: 'number' },
      { key: 'notes', label: 'Notes', type: 'textarea' }] as Field[]}
    onSave={(v: any) => { A.saveReminder({ ...v, id: r?.id ?? A.uid(), status: r?.status ?? 'open', dueKm: num(v.dueKm), everyKm: num(v.everyKm), everyDays: Math.floor(num(v.everyDays)), everyMonths: Math.floor(num(v.everyMonths)) }); ui.toast('Reminder saved'); }}
    extra={r && <Button variant="danger" onClick={() => ask(ui, 'Delete this reminder?', 'Past service records are not affected.', () => { A.deleteReminder(r.id); onClose(); })}>Delete</Button>} />;
}

const KIND_NAME: Record<string, string> = { task: 'task category', type: 'task type', expense: 'expense category', income: 'income category', service: 'maintenance type' };
function CategoryDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'category' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const c = data.categories.find(x => x.id === d.id);
  const kind = (c?.kind ?? d.categoryKind) as CategoryKind;
  const choose: Field = { key: 'kind', label: 'Used for', type: 'select', options: Object.entries(KIND_NAME).map(([k, v]) => [k, v[0].toUpperCase() + v.slice(1)]) };
  return <FormModal title={c ? `Rename ${KIND_NAME[kind]}` : `New ${KIND_NAME[kind]}`} onClose={onClose} initial={{ name: c?.name ?? '', kind }}
    fields={[{ key: 'name', label: 'Name', required: true }, ...(c ? [] : [choose])]}
    onSave={(v: any) => { c ? A.saveCategory({ ...c, name: v.name.trim() }) : A.addCategory(v.kind, v.name.trim()); ui.toast('Saved'); }}
    extra={c && <Button variant="danger" onClick={() => ask(ui, `Delete “${c.name}”?`, 'It disappears from lists and its quick activities are removed. Existing records keep the name.', () => { A.deleteCategory(c); onClose(); })}>Delete</Button>} />;
}

function ActivityDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'activity' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const a = data.activities.find(x => x.id === d.id);
  return <FormModal title={a ? 'Edit activity' : 'New activity'} onClose={onClose}
    initial={a ?? { name: '', categoryId: d.categoryId ?? cats(data, 'task')[0]?.id ?? '' }}
    fields={[{ key: 'name', label: 'Activity name', required: true }, catField(data, 'categoryId', 'Category', 'task', a?.categoryId)]}
    onSave={(v: any) => { A.saveActivity({ id: a?.id ?? A.uid(), name: v.name.trim(), categoryId: v.categoryId }); ui.toast('Saved'); }}
    extra={a && <Button variant="danger" onClick={() => ask(ui, `Delete “${a.name}”?`, 'Tasks already created from it stay.', () => { A.deleteActivity(a.id); onClose(); })}>Delete</Button>} />;
}

function AddDialog({ onClose }: { onClose: () => void }) {
  const ui = useUI();
  const [quick, setQuick] = useState('');
  const data = getData();
  const add = () => {
    if (!quick.trim()) return;
    A.saveSeries({ ...A.blankDetails(), id: A.uid(), kind: 'task', title: quick.trim(), categoryId: cats(data, 'task').find(c => c.id === 'task-other')?.id ?? cats(data, 'task')[0]?.id ?? '',
      rec: { freq: 'none' }, start: today(), from: today(), status: 'active', createdAt: new Date().toISOString() });
    ui.toast('Added to today'); onClose();
  };
  const choices: [string, any, Dialog][] = [
    ['Task', LuListChecks, { kind: 'series', type: 'task' }], ['Expense', LuArrowUpRight, { kind: 'tx', type: 'expense' }],
    ['Income', LuArrowDownLeft, { kind: 'tx', type: 'income' }], ['Bill', LuReceipt, { kind: 'series', type: 'bill' }],
    ['Subscription', LuRepeat, { kind: 'series', type: 'sub' }], ['Vehicle', LuCar, { kind: 'vehicle' }],
    ['Service or fuel', LuWrench, { kind: 'log' }], ['Vehicle reminder', LuBell, { kind: 'reminder' }],
    ['Debt', LuLandmark, { kind: 'debt' }],
    ['Category or type', LuTag, { kind: 'category', categoryKind: 'task' }], ['Activity', LuZap, { kind: 'activity' }],
  ];
  return <Modal title="Add anything" onClose={onClose}>
    <div className="flex gap-2">
      <input data-autofocus aria-label="Quick task for today" placeholder="Quick task for today…" value={quick}
        onChange={(e: any) => setQuick(e.target.value)} onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 text-[16px] outline-none focus:border-accent sm:text-sm" />
      <Button variant="primary" onClick={add} disabled={!quick.trim()}>Add</Button>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-2">
      {choices.map(([label, Icon, dialog]) => <Button key={label} className="justify-start !min-h-12" onClick={() => ui.open(dialog)}>
        <Icon className="text-accent" />{label}</Button>)}
    </div>
  </Modal>;
}

function OdometerDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'odometer' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  if (!data.vehicles.length) return <NeedVehicle onClose={onClose} />;
  const entry = data.odometerLogs.find(o => o.id === d.id);
  const vid = entry?.vehicleId ?? d.vehicleId ?? data.vehicles[0].id;
  return <FormModal title={entry ? 'Edit odometer reading' : 'Log odometer reading'} onClose={onClose}
    initial={entry ?? { vehicleId: vid, date: today(), odometer: data.vehicles.find(v => v.id === vid)?.odometer || '', notes: '' }}
    fields={[
      { key: 'vehicleId', label: 'Vehicle', type: 'select', half: true, options: data.vehicles.map(v => [v.id, v.name]) },
      { key: 'date', label: 'Date', type: 'date', required: true, half: true },
      { key: 'odometer', label: 'Kilometres', type: 'number', required: true },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ]}
    onSave={(v: any) => {
      const triggered = A.saveOdometer({ ...v, id: entry?.id ?? A.uid(), odometer: num(v.odometer) });
      ui.toast(triggered ? `Odometer updated · ${triggered} reminder${triggered > 1 ? 's' : ''} due/soon` : 'Odometer updated');
    }}
    extra={entry && <Button variant="danger" onClick={() => ask(ui, 'Delete this reading?', 'The odometer entry will be removed.', () => { A.deleteOdometer(entry.id); onClose(); })}>Delete</Button>} />;
}

function PucDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'puc' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  if (!data.vehicles.length) return <NeedVehicle onClose={onClose} />;
  const p = data.pucCerts.find(x => x.id === d.id);
  const vid = p?.vehicleId ?? d.vehicleId ?? data.vehicles[0].id;
  return <FormModal title={p ? 'Edit PUC certificate' : 'Add PUC certificate'} onClose={onClose}
    initial={p ?? { vehicleId: vid, certNumber: '', issueDate: today(), expiryDate: '', fileName: '', fileData: '', notes: '' }}
    before={(vals: any, set: (k: string, v: any) => void) => <div className="mb-4 rounded-[2px] border border-line bg-bg p-3">
      <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Certificate image or PDF (optional)</label>
      <input type="file" accept="image/*,.pdf" className="mt-2 block w-full text-xs text-muted file:mr-3 file:rounded-[2px] file:border file:border-line file:bg-surface file:px-2.5 file:py-1.5 file:font-mono file:text-[10px] file:uppercase file:text-fg"
        onChange={(e: any) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 1_500_000) return ui.toast('File too large (max 1.5 MB)');
          const r = new FileReader();
          r.onload = () => { set('fileName', f.name); set('fileData', String(r.result || '')); };
          r.readAsDataURL(f);
        }} />
      {vals.fileName && <p className="mt-1.5 font-mono text-[11px] text-accent-strong">Attached: {vals.fileName}</p>}
    </div>}
    fields={[
      { key: 'vehicleId', label: 'Vehicle', type: 'select', half: true, options: data.vehicles.map(v => [v.id, v.name]) },
      { key: 'certNumber', label: 'Certificate number', required: true, half: true },
      { key: 'issueDate', label: 'Issue date', type: 'date', required: true, half: true },
      { key: 'expiryDate', label: 'Expiry date', type: 'date', required: true, half: true },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ]}
    onSave={(v: any) => { A.savePuc({ ...v, id: p?.id ?? A.uid(), certNumber: v.certNumber.trim() }); ui.toast('PUC certificate saved'); }}
    extra={p && <Button variant="danger" onClick={() => ask(ui, 'Delete this PUC certificate?', 'This certificate record will be removed.', () => { A.deletePuc(p.id); onClose(); })}>Delete</Button>} />;
}

function DebtDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'debt' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const debt = data.debts.find(x => x.id === d.id);
  return <FormModal title={debt ? 'Edit debt' : 'Register debt'} onClose={onClose}
    initial={debt ?? {
      name: '', lender: '', originalAmount: '', currentBalance: '', interestRate: '',
      interestType: 'interest-bearing', category: 'personal',
      borrowingDate: today(), startDate: today(), monthlyAmount: '', nextDueDate: today(), notes: '', status: 'active',
    }}
    fields={(v: any) => [
      { key: 'name', label: 'Debt name', required: true, half: true },
      { key: 'lender', label: 'Lender name', required: true, half: true },
      { key: 'category', label: 'Debt category', type: 'select', half: true, options: [['personal', 'Personal loan'], ['bank', 'Bank loan'], ['family', 'Friends and family'], ['other', 'Other debt']] },
      { key: 'interestType', label: 'Interest type', type: 'select', half: true, options: [['interest-bearing', 'Interest-bearing'], ['interest-free', 'Interest-free']] },
      { key: 'originalAmount', label: 'Original borrowed amount', type: 'number', required: true, half: true },
      { key: 'currentBalance', label: 'Current outstanding balance', type: 'number', half: true, hint: 'Leave blank to match original amount' },
      { key: 'interestRate', label: 'Interest rate (% p.a.)', type: 'number', half: true, show: (x: any) => x.interestType === 'interest-bearing' },
      { key: 'monthlyAmount', label: 'Monthly repayment amount', type: 'number', required: true, half: true },
      { key: 'borrowingDate', label: 'Borrowing date', type: 'date', required: true, half: true },
      { key: 'startDate', label: 'Repayment start date', type: 'date', required: true, half: true },
      { key: 'nextDueDate', label: 'Next repayment due date', type: 'date', required: true },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ] as Field[]}
    onSave={(v: any) => {
      const orig = num(v.originalAmount);
      const bal = v.currentBalance === '' || v.currentBalance == null ? orig : num(v.currentBalance);
      A.saveDebt({
        ...v, id: debt?.id ?? A.uid(), name: v.name.trim(), lender: v.lender.trim(),
        originalAmount: orig, currentBalance: bal, interestRate: v.interestType === 'interest-bearing' ? num(v.interestRate) : 0,
        monthlyAmount: num(v.monthlyAmount), status: bal <= 0 ? 'paid' : 'active',
      });
      ui.toast('Debt saved');
    }}
    extra={debt && <Button variant="danger" onClick={() => ask(ui, `Delete "${debt.name}"?`, 'All repayment history for this debt will also be removed.', () => { A.deleteDebt(debt.id); onClose(); })}>Delete</Button>} />;
}

function RepaymentDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'repayment' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  if (!data.debts.length) return <Modal title="Register a debt first" onClose={onClose} footer={<Button variant="primary" onClick={() => ui.open({ kind: 'debt' })}>Register debt</Button>}>
    <p className="text-sm text-muted">Repayments must be linked to a registered debt.</p></Modal>;
  const rep = data.repayments.find(r => r.id === d.id);
  const debtId = rep?.debtId ?? d.debtId ?? data.debts[0].id;
  const debt = data.debts.find(x => x.id === debtId) ?? data.debts[0];
  const defAmt = debt.monthlyAmount || debt.currentBalance || '';
  return <FormModal title={rep ? 'Edit repayment' : 'Record repayment'} onClose={onClose}
    initial={rep ?? { debtId, date: today(), amount: defAmt, principal: defAmt, interest: 0, method: '', notes: '' }}
    fields={[
      { key: 'debtId', label: 'Debt', type: 'select', options: data.debts.map(x => [x.id, `${x.name} (${money(x.currentBalance)} left)`]) },
      { key: 'date', label: 'Repayment date', type: 'date', required: true, half: true },
      { key: 'amount', label: 'Repayment amount', type: 'number', required: true, half: true },
      { key: 'principal', label: 'Principal amount', type: 'number', required: true, half: true },
      { key: 'interest', label: 'Interest amount', type: 'number', half: true },
      METHOD,
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ]}
    onSave={(v: any) => {
      A.saveRepayment({ ...v, id: rep?.id ?? A.uid(), amount: num(v.amount), principal: num(v.principal), interest: num(v.interest) });
      ui.toast('Repayment recorded · balance updated');
    }}
    extra={rep && <Button variant="danger" onClick={() => ask(ui, 'Delete this repayment?', 'The debt balance will be recalculated.', () => { A.deleteRepayment(rep.id); onClose(); })}>Delete</Button>} />;
}

function ProfileDialog({ onClose }: { onClose: () => void }) {
  const ui = useUI();
  const s = getSettings();
  return <FormModal title="Edit profile" initial={{ profileName: s.profileName || 'Samdaniel' }}
    fields={[{ key: 'profileName', label: 'Profile name', required: true, placeholder: 'Your name' }]}
    onSave={(v: any) => { setSettings({ profileName: v.profileName.trim() }); ui.toast('Profile updated'); }}
    onClose={onClose} />;
}

export function DialogHost({ dialog, onClose }: { dialog: Dialog; onClose: () => void }) {
  const { data } = useStore();
  const p = { data, onClose };
  switch (dialog.kind) {
    case 'add': return <AddDialog onClose={onClose} />;
    case 'series': return <SeriesDialog d={dialog} {...p} />;
    case 'item': return <ItemDialog d={dialog} {...p} />;
    case 'pay': return <PayDialog d={dialog} onClose={onClose} />;
    case 'tx': return <TxDialog d={dialog} {...p} />;
    case 'vehicle': return <VehicleDialog id={dialog.id} {...p} />;
    case 'log': return <LogDialog d={dialog} {...p} />;
    case 'reminder': return <ReminderDialog d={dialog} {...p} />;
    case 'category': return <CategoryDialog d={dialog} {...p} />;
    case 'activity': return <ActivityDialog d={dialog} {...p} />;
    case 'odometer': return <OdometerDialog d={dialog} {...p} />;
    case 'puc': return <PucDialog d={dialog} {...p} />;
    case 'debt': return <DebtDialog d={dialog} {...p} />;
    case 'repayment': return <RepaymentDialog d={dialog} {...p} />;
    case 'profile': return <ProfileDialog onClose={onClose} />;
  }
}
