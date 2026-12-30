import { useState } from 'react';
import { relDate, fmtDate, monthOf } from '../core/dates';
import { useStore } from '../core/store';
import { useUI, type Dialog } from '../ui/context';
import { catName, repeatLabel } from '../ui/dialogs';
import { Badge, Modal } from '../ui/kit';

interface Hit { id: string; type: string; title: string; sub: string; date: string; categoryId: string; status: string; priority: string; open: Dialog }

export function Search({ onClose }: { onClose: () => void }) {
  const { data } = useStore();
  const ui = useUI();
  const [f, setF] = useState({ q: '', type: '', month: '', date: '', category: '', status: '', priority: '' });
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const vname = (id: string) => data.vehicles.find(v => v.id === id)?.name ?? '';
  const base = { date: '', categoryId: '', status: '', priority: '' };
  const hits: Hit[] = [
    ...data.items.filter(i => i.status !== 'deleted').map(i => ({ id: i.id, type: i.kind === 'task' ? 'Task' : i.kind === 'bill' ? 'Bill' : 'Subscription', title: i.title,
      sub: `${catName(data, i.categoryId)} ${i.provider} ${i.description} ${i.notes}`, date: i.date, categoryId: i.categoryId, status: i.status, priority: i.kind === 'task' ? i.priority : '', open: { kind: 'item', id: i.id } as Dialog })),
    ...data.series.filter(s => s.kind !== 'task').map(s => ({ ...base, id: 's' + s.id, type: s.kind === 'bill' ? 'Bill' : 'Subscription', title: s.title, sub: `${repeatLabel(s.rec)} plan ${s.provider} ${s.notes}`, categoryId: s.categoryId, open: { kind: 'series', type: s.kind, id: s.id } as Dialog })),
    ...data.categories.filter(c => !c.archived).map(c => ({ ...base, id: c.id, type: 'Category', title: c.name, sub: c.kind, categoryId: c.id, open: { kind: 'category', categoryKind: c.kind, id: c.id } as Dialog })),
    ...data.activities.map(a => ({ ...base, id: a.id, type: 'Activity', title: a.name, sub: catName(data, a.categoryId), categoryId: a.categoryId, open: { kind: 'activity', id: a.id } as Dialog })),
    ...data.vehicles.map(v => ({ ...base, id: v.id, type: 'Vehicle', title: v.name, sub: `${v.reg} ${v.type} ${v.notes}`, open: { kind: 'vehicle', id: v.id } as Dialog })),
    ...data.logs.map(l => ({ ...base, id: l.id, type: 'Maintenance', title: `${catName(data, l.typeId)} · ${vname(l.vehicleId)}`, sub: `${l.vendor} ${l.notes}`, date: l.date, categoryId: l.typeId, open: { kind: 'log', id: l.id } as Dialog })),
    ...data.serviceEvents.map(se => ({ ...base, id: se.id, type: 'Maintenance', title: `${se.generalServiceCompleted ? (se.serviceMilestoneLabel || 'General service') : (se.otherWork || 'Component service')} · ${vname(se.vehicleId)}`, sub: `${se.serviceCenter} ${se.otherWork} ${se.notes} ${se.odometer} km`, date: se.date, open: { kind: 'service-event', vehicleId: se.vehicleId, id: se.id } as Dialog })),
    ...data.reminders.map(r => ({ ...base, id: r.id, type: 'Maintenance', title: `${catName(data, r.typeId)} reminder · ${vname(r.vehicleId)}`, sub: r.notes, date: r.dueDate, categoryId: r.typeId, status: r.status === 'open' ? 'pending' : 'done', open: { kind: 'reminder', id: r.id } as Dialog })),
    ...data.tx.map(t => ({ ...base, id: t.id, type: 'Transaction', title: t.note || catName(data, t.categoryId), sub: `${t.type} ${t.amount} ${t.method}`, date: t.date, categoryId: t.categoryId, open: { kind: 'tx', type: t.type, id: t.id } as Dialog })),
  ];
  const active = Object.values(f).some(Boolean);
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = !active ? [] : hits.filter(h => words.every(w => `${h.title} ${h.sub}`.toLowerCase().includes(w))
    && (!f.type || h.type === f.type) && (!f.month || (h.date && monthOf(h.date) === f.month)) && (!f.date || h.date === f.date)
    && (!f.category || h.categoryId === f.category) && (!f.status || h.status === f.status) && (!f.priority || h.priority === f.priority))
    .sort((a, b) => b.date.localeCompare(a.date));
  const input = 'min-h-10 w-full min-w-0 rounded-lg border border-line bg-bg px-2 text-[16px] sm:text-sm';
  const opts = (label: string, key: keyof typeof f, list: [string, string][]) =>
    <select aria-label={label} className={input} value={f[key]} onChange={set(key)}><option value="">{label}</option>{list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;

  return <Modal title="Search" onClose={onClose}>
    <input data-autofocus aria-label="Search everything" placeholder="Tasks, bills, vehicles, records…" className={input} value={f.q} onChange={set('q')} />
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {opts('Everything', 'type', ['Task', 'Category', 'Activity', 'Bill', 'Subscription', 'Vehicle', 'Maintenance', 'Transaction'].map(x => [x, x]))}
      {opts('Any category', 'category', data.categories.filter(c => !c.archived).map(c => [c.id, c.name]))}
      {opts('Any status', 'status', [['pending', 'Pending'], ['done', 'Completed / paid'], ['skipped', 'Skipped']])}
      {opts('Any priority', 'priority', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']])}
      <label className="text-xs text-muted">Month<input type="month" aria-label="Month" className={input} value={f.month} onChange={set('month')} /></label>
      <label className="text-xs text-muted">Date<input type="date" aria-label="Date" className={input} value={f.date} onChange={set('date')} /></label>
    </div>
    <p className="mt-3 text-xs text-muted" aria-live="polite">{active ? `${found.length} result${found.length === 1 ? '' : 's'}` : 'Type or choose a filter.'}</p>
    <ul>{found.slice(0, 60).map(h => <li key={h.type + h.id} className="border-b border-line last:border-0">
      <button type="button" data-testid="hit" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => { onClose(); if (h.date) ui.setMonth(monthOf(h.date)); ui.open(h.open); }}>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm">{h.title}</span>{h.date && <span className="block text-xs text-muted">{relDate(h.date) === 'Today' ? 'Today' : fmtDate(h.date)}{h.status && ` · ${h.status === 'done' ? 'completed' : h.status}`}</span>}</span>
        <Badge>{h.type}</Badge></button></li>)}</ul>
    {found.length > 60 && <p className="pt-2 text-xs text-muted">Showing the 60 most recent. Add a filter to narrow down.</p>}
  </Modal>;
}
