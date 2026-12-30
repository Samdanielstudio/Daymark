/** Widget Library & per-widget Settings modals for the customisable Dashboard. */
import { useState } from 'react';
import { LuEye, LuEyeOff, LuPlus, LuRotateCcw, LuSearch, LuTrash2 } from 'react-icons/lu';
import type { Data } from '../core/types';
import {
  getWidgetMeta,
  SIZE_LABEL,
  WIDGET_CATALOGUE,
  type WidgetCategory,
  type WidgetInstance,
  type WidgetSize,
  type WidgetType,
} from '../core/widgets';
import { useUI } from './context';
import { Badge, Button, cx, Modal, Tabs } from './kit';

const CATS: ('All' | 'Essential' | WidgetCategory)[] = ['All', 'Essential', 'Daily', 'Vehicles', 'Finance', 'Subscriptions', 'Reminders', 'Archive'];

export function WidgetLibraryModal({
  widgets,
  onAdd,
  onToggleHide,
  onRemove,
  onReset,
  onClose,
}: {
  widgets: WidgetInstance[];
  onAdd: (type: WidgetType) => void;
  onToggleHide: (id: string) => void;
  onRemove: (id: string) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const ui = useUI();
  const [tab, setTab] = useState<'available' | 'active' | 'hidden'>('available');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<'All' | 'Essential' | WidgetCategory>('All');

  const active = widgets.filter(w => !w.hidden);
  const hidden = widgets.filter(w => !!w.hidden);
  const presentTypes = new Set(widgets.map(w => w.type));

  const query = q.trim().toLowerCase();
  const catalogue = WIDGET_CATALOGUE.filter(m => {
    if (cat === 'Essential' && m.tier !== 'essential') return false;
    if (cat !== 'All' && cat !== 'Essential' && m.category !== cat) return false;
    if (query && !`${m.name} ${m.description} ${m.category}`.toLowerCase().includes(query)) return false;
    return true;
  });

  return <Modal
    title="Widgets"
    onClose={onClose}
    footer={<>
      <Button variant="danger" className="mr-auto" onClick={() => ui.confirm({
        title: 'Reset dashboard layout?',
        body: 'Restores the default widget order, sizes, and visibility. None of your tasks, finances, or vehicle records will be deleted.',
        actions: [{ label: 'Reset layout', danger: true, run: () => { onReset(); onClose(); } }],
      })}><LuRotateCcw size={13} />Reset layout</Button>
      <Button variant="primary" onClick={onClose}>Done</Button>
    </>}
  >
    <div className="flex flex-col gap-3">
      <Tabs value={tab} onChange={setTab} options={[
        ['available', `Available (${WIDGET_CATALOGUE.length})`],
        ['active', `Active (${active.length})`],
        ['hidden', `Hidden (${hidden.length})`],
      ]} />

      {tab === 'available' && <>
        <div className="relative">
          <LuSearch size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input placeholder="Search widgets…" value={q} onChange={(e: any) => setQ(e.target.value)}
            className="min-h-9 w-full rounded-[2px] border border-line bg-bg pl-8 pr-3 text-xs text-fg outline-none focus:border-accent" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CATS.map(c => (
            <button key={c} type="button" onClick={() => setCat(c)} className={cx(
              'rounded-[2px] border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors',
              cat === c ? 'border-accent bg-accent text-ink' : 'border-line bg-bg text-muted hover:text-fg',
            )}>{c}</button>
          ))}
        </div>
        <ul className="divide-y divide-line">
          {catalogue.map(m => {
            const exists = presentTypes.has(m.type);
            const canAdd = m.allowMultiple || !exists;
            return <li key={m.type} className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-fg">{m.name}</span>
                  <Badge>{m.category}</Badge>
                  <Badge tone={m.tier === 'essential' ? 'good' : 'plain'}>{m.tier}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted">{m.description}</p>
              </div>
              {canAdd
                ? <Button variant="primary" className="!min-h-8 shrink-0 !px-2.5 !text-[10px]" onClick={() => onAdd(m.type)}><LuPlus size={12} />Add</Button>
                : <Badge tone="good">Added</Badge>}
            </li>;
          })}
        </ul>
      </>}

      {tab === 'active' && (
        active.length ? <ul className="divide-y divide-line">{active.map(w => {
          const m = getWidgetMeta(w.type);
          return <li key={w.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-fg">{w.title || m?.name || w.type}</div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted">{m?.category} · {SIZE_LABEL[w.size]}</div>
            </div>
            <div className="flex gap-1.5">
              <Button variant="quiet" className="!min-h-8 !px-2 !text-[10px]" onClick={() => onToggleHide(w.id)}><LuEyeOff size={12} />Hide</Button>
              <Button variant="danger" className="!min-h-8 !px-2 !text-[10px]" onClick={() => onRemove(w.id)}><LuTrash2 size={12} /></Button>
            </div>
          </li>;
        })}</ul> : <p className="py-4 text-xs text-muted">No active widgets. Add some from Available.</p>
      )}

      {tab === 'hidden' && (
        hidden.length ? <ul className="divide-y divide-line">{hidden.map(w => {
          const m = getWidgetMeta(w.type);
          return <li key={w.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-fg">{w.title || m?.name || w.type}</div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted">{m?.category} · {SIZE_LABEL[w.size]}</div>
            </div>
            <div className="flex gap-1.5">
              <Button variant="primary" className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => onToggleHide(w.id)}><LuEye size={12} />Restore</Button>
              <Button variant="danger" className="!min-h-8 !px-2 !text-[10px]" onClick={() => onRemove(w.id)}><LuTrash2 size={12} /></Button>
            </div>
          </li>;
        })}</ul> : <p className="py-4 text-xs text-muted">No hidden widgets.</p>
      )}
    </div>
  </Modal>;
}

export function WidgetSettingsModal({
  widget,
  data,
  onSave,
  onHide,
  onRemove,
  onClose,
}: {
  widget: WidgetInstance;
  data: Data;
  onSave: (patch: Partial<WidgetInstance>) => void;
  onHide: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const meta = getWidgetMeta(widget.type);
  const [title, setTitle] = useState(widget.title ?? '');
  const [size, setSize] = useState<WidgetSize>(widget.size);
  const [vehicleId, setVehicleId] = useState(widget.config?.vehicleId ?? '');

  const inputCls = 'min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 text-sm text-fg outline-none focus:border-accent';
  const lblCls = 'mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted';

  return <Modal
    title={`Widget settings · ${meta?.name ?? widget.type}`}
    onClose={onClose}
    footer={<>
      <div className="mr-auto flex gap-1.5">
        <Button variant="quiet" onClick={() => { onHide(); onClose(); }}><LuEyeOff size={13} />Hide</Button>
        <Button variant="danger" onClick={() => { onRemove(); onClose(); }}><LuTrash2 size={13} />Remove</Button>
      </div>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={() => {
        onSave({
          title: title.trim() || undefined,
          size,
          config: meta?.supportsVehicle ? { ...(widget.config || {}), vehicleId: vehicleId || undefined } : widget.config,
        });
        onClose();
      }}>Save</Button>
    </>}
  >
    <div className="flex flex-col gap-3.5">
      <div>
        <label className={lblCls}>Custom title (optional)</label>
        <input className={inputCls} placeholder={meta?.name} value={title} onChange={(e: any) => setTitle(e.target.value)} />
      </div>
      <div>
        <label className={lblCls}>Display size</label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(['small', 'medium', 'large', 'full'] as WidgetSize[]).map(sz => (
            <button key={sz} type="button" onClick={() => setSize(sz)} className={cx(
              'min-h-9 rounded-[2px] border font-mono text-[10px] uppercase tracking-wider transition-colors',
              size === sz ? 'border-accent bg-accent text-ink' : 'border-line bg-bg text-muted hover:text-fg',
            )}>{SIZE_LABEL[sz]}</button>
          ))}
        </div>
      </div>
      {meta?.supportsVehicle && (
        <div>
          <label className={lblCls}>Vehicle filter</label>
          <select className={inputCls} value={vehicleId} onChange={(e: any) => setVehicleId(e.target.value)}>
            <option value="">All vehicles</option>
            {data.vehicles.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>
      )}
    </div>
  </Modal>;
}
