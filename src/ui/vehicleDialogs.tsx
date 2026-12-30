/** Dedicated dialogs for the intelligent two-wheeler maintenance workflow. */
import { useState } from 'react';
import { LuCheck, LuShieldCheck, LuTriangleAlert } from 'react-icons/lu';
import * as A from '../core/actions';
import { addDays, today } from '../core/dates';
import { evaluateVehicle } from '../core/maintenance';
import { DEFAULT_MAINT_THRESHOLDS, getSettings, setSettings } from '../core/settings';
import type { Data, ServiceEvent } from '../core/types';
import { ACTION_LABELS, VEHICLE_PROFILES, type ComponentRule, type MaintenanceAction } from '../core/vehicleDb';
import { ask, useUI, type Dialog } from './context';
import { Badge, Button, FormModal, Modal } from './kit';

const num = (v: unknown) => Number(v) || 0;
const inputCls = 'w-full min-h-10 rounded-[2px] border border-line bg-bg px-3 text-[16px] sm:text-sm text-fg outline-none focus:border-accent';
const labelCls = 'mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-muted';

/**
 * Record Service Dialog.
 * Critical rule: Checking "General service completed" does NOT automatically check or reset components.
 * Users explicitly check only the work actually performed.
 */
export function ServiceEventDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'service-event' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const existing = data.serviceEvents.find(e => e.id === d.id);
  const v = data.vehicles.find(x => x.id === (existing?.vehicleId ?? d.vehicleId));
  if (!v) return null;
  const ev = evaluateVehicle(v, data, getSettings().maintThresholds);
  const profile = ev.profile;

  const [date, setDate] = useState(existing?.date ?? today());
  const [odometer, setOdometer] = useState(String(existing?.odometer ?? v.odometer ?? ''));
  const [serviceCenter, setServiceCenter] = useState(existing?.serviceCenter ?? '');
  const [generalDone, setGeneralDone] = useState(existing?.generalServiceCompleted ?? true);
  const [milestoneId, setMilestoneId] = useState(existing?.serviceMilestoneId ?? d.prefillMilestoneId ?? ev.nextService?.milestoneId ?? '');
  const [selected, setSelected] = useState<string[]>(existing?.completedComponents ?? d.prefillComponents ?? []);
  const [otherWork, setOtherWork] = useState(existing?.otherWork ?? '');
  const [cost, setCost] = useState(existing?.cost ? String(existing.cost) : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [err, setErr] = useState('');

  // Group selectable components from the vehicle's own backend profile (plus tracked replacements)
  const grouped = new Map<string, { id: string; name: string; action: string; hint: string }[]>();
  if (profile) {
    const push = (group: string, item: { id: string; name: string; action: string; hint: string }) => {
      if (!grouped.has(group)) grouped.set(group, []);
      if (!grouped.get(group)!.some(x => x.id === item.id)) grouped.get(group)!.push(item);
    };
    for (const c of profile.components) {
      push(c.serviceGroup || 'Other', {
        id: c.id,
        name: c.name,
        action: c.action,
        hint: ACTION_LABELS[c.action],
      });
    }
    for (const tr of profile.trackedReplacements) {
      if (!profile.components.some(c => c.id === tr.componentId)) {
        push('Brakes & Tyres', {
          id: tr.componentId,
          name: tr.name,
          action: 'replace',
          hint: 'Replace (condition-based)',
        });
      }
    }
  }

  const toggle = (id: string) => {
    setSelected(cur => cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
  };

  const milestoneChoices = profile?.milestones ?? [];
  const submit = () => {
    if (!date) { setErr('Enter the service date.'); return; }
    const odoVal = Math.round(num(odometer));
    if (odoVal < 0) { setErr('Enter a valid odometer reading.'); return; }
    const chosenMs = milestoneChoices.find(m => m.id === milestoneId);
    const componentActions: Record<string, string> = {};
    for (const cid of selected) {
      const rule = profile?.components.find((c: ComponentRule) => c.id === cid);
      componentActions[cid] = rule?.action ?? 'replace';
    }
    const event: ServiceEvent = {
      id: existing?.id ?? A.uid(),
      vehicleId: v.id,
      date,
      odometer: odoVal,
      serviceCenter: serviceCenter.trim(),
      generalServiceCompleted: generalDone,
      serviceMilestoneId: generalDone && chosenMs ? chosenMs.id : undefined,
      serviceMilestoneLabel: generalDone ? (chosenMs?.label ?? 'General service') : undefined,
      completedComponents: selected,
      componentActions,
      otherWork: otherWork.trim(),
      cost: num(cost),
      notes: notes.trim(),
    };
    A.recordServiceEvent(event);
    ui.toast(`Service recorded · ${selected.length} component${selected.length === 1 ? '' : 's'} updated`);
    onClose();
  };

  return <Modal
    title={existing ? `Edit service · ${v.name}` : `Record service · ${v.name}`}
    onClose={onClose}
    footer={<>
      {existing && <div className="mr-auto">
        <Button variant="danger" onClick={() => ask(ui, 'Delete this service record?', 'Affected component intervals will recalculate from remaining history, and the linked expense will be removed.', () => { A.deleteServiceEvent(existing.id); onClose(); })}>Delete</Button>
      </div>}
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={submit} data-testid="save">Save Service</Button>
    </>}
  >
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Service date *</label>
          <input type="date" className={inputCls} value={date} onChange={(e: any) => setDate(e.target.value)} />
        </div>
        <div>
          <label className={labelCls}>Odometer (km) *</label>
          <input type="number" min={0} inputMode="decimal" className={inputCls} value={odometer} onChange={(e: any) => setOdometer(e.target.value)} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className={labelCls}>Service centre</label>
          <input className={inputCls} placeholder="Authorised centre / workshop" value={serviceCenter} onChange={(e: any) => setServiceCenter(e.target.value)} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className={labelCls}>Service cost</label>
          <input type="number" min={0} step="any" inputMode="decimal" className={inputCls} placeholder="Added to Finance expenses" value={cost} onChange={(e: any) => setCost(e.target.value)} />
        </div>
      </div>

      <div className="rounded-[2px] border border-line bg-bg p-3">
        <label className="flex items-center gap-2.5 text-sm font-medium text-fg">
          <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={generalDone} onChange={(e: any) => setGeneralDone(e.target.checked)} />
          General service completed
        </label>
        {generalDone && milestoneChoices.length > 0 && (
          <div className="mt-2.5">
            <label className={labelCls}>Milestone completed</label>
            <select className={inputCls} value={milestoneId} onChange={(e: any) => setMilestoneId(e.target.value)}>
              <option value="">General / scheduled service</option>
              {milestoneChoices.map(m => <option key={m.id} value={m.id}>{m.label} ({m.isRecurring ? `Every ${m.recurringKm?.toLocaleString('en-IN')} km` : `${m.minKm.toLocaleString('en-IN')}–${m.maxKm.toLocaleString('en-IN')} km`})</option>)}
            </select>
          </div>
        )}
        <p className="mt-2 flex items-start gap-1.5 font-mono text-[10px] leading-relaxed text-muted">
          <LuShieldCheck size={12} className="mt-0.5 shrink-0 text-accent-strong" />
          Only the components you explicitly check below will have their maintenance intervals reset.
        </p>
      </div>

      {[...grouped.entries()].map(([group, items]) => (
        <div key={group} className="border-t border-line pt-3">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{group}</div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {items.map(it => {
              const checked = selected.includes(it.id);
              return <label key={it.id} className={`flex cursor-pointer items-center justify-between gap-2 rounded-[2px] border px-2.5 py-2 text-xs transition-colors ${checked ? 'border-accent bg-accent/15 text-fg' : 'border-line bg-bg/60 text-fg/85 hover:bg-raised/60'}`}>
                <span className="flex min-w-0 items-center gap-2">
                  <input type="checkbox" checked={checked} onChange={() => toggle(it.id)} className="size-3.5 shrink-0 accent-[var(--color-accent)]" />
                  <span className="truncate">{it.name}</span>
                </span>
                <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-muted">{it.hint}</span>
              </label>;
            })}
          </div>
        </div>
      ))}

      <div className="grid grid-cols-1 gap-3 border-t border-line pt-3">
        <div>
          <label className={labelCls}>Additional work performed</label>
          <input className={inputCls} placeholder="Any extra repair or adjustment…" value={otherWork} onChange={(e: any) => setOtherWork(e.target.value)} />
        </div>
        <div>
          <label className={labelCls}>Notes</label>
          <textarea rows={2} className={inputCls + ' py-2'} value={notes} onChange={(e: any) => setNotes(e.target.value)} />
        </div>
      </div>

      {err && <p className="text-xs text-bad" role="alert">{err}</p>}
    </div>
  </Modal>;
}

/** Quick single-component completion (e.g. 500 km chain lube or rear tyre replacement). */
export function ComponentActionDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'component-action' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const v = data.vehicles.find(x => x.id === d.vehicleId);
  if (!v) return null;
  const actionOpts = Object.entries(ACTION_LABELS) as [MaintenanceAction, string][];
  return <FormModal
    title={`${d.name} · ${v.name}`}
    saveLabel="Record"
    onClose={onClose}
    initial={{
      action: d.defaultAction || 'replace',
      date: today(),
      odometer: v.odometer || '',
      serviceCenter: '',
      cost: '',
      notes: '',
    }}
    fields={[
      { key: 'action', label: 'Action performed', type: 'select', options: actionOpts },
      { key: 'date', label: 'Date', type: 'date', required: true, half: true },
      { key: 'odometer', label: 'Odometer (km)', type: 'number', required: true, half: true },
      { key: 'cost', label: 'Cost (optional)', type: 'number', half: true, hint: 'Added to Finance expenses' },
      { key: 'serviceCenter', label: 'Workshop / Self', half: true, placeholder: 'Self / TVS service' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ]}
    onSave={(vals: any) => {
      A.recordComponentAction(
        v.id, d.componentId, d.name,
        ACTION_LABELS[vals.action as MaintenanceAction] ?? vals.action,
        vals.date, num(vals.odometer), num(vals.cost), vals.notes?.trim() ?? '', vals.serviceCenter?.trim() ?? '',
      );
      ui.toast(`${d.name} recorded`);
    }}
  />;
}

/** Defer a maintenance alert without marking the component serviced/replaced. */
export function DeferComponentDialog({ d, onClose }: { d: Extract<Dialog, { kind: 'defer-component' }>; onClose: () => void }) {
  const ui = useUI();
  return <FormModal
    title={`Defer: ${d.name}`}
    saveLabel="Defer alert"
    onClose={onClose}
    before={() => <p className="mb-4 text-xs text-muted">Deferring snoozes the alert until the date or odometer reading below. It does not mark the component as serviced or replaced.</p>}
    initial={{ untilDate: d.suggestedDate || addDays(today(), 14), untilKm: d.suggestedKm ?? '' }}
    fields={[
      { key: 'untilDate', label: 'Snooze until date', type: 'date', half: true },
      { key: 'untilKm', label: 'Snooze until (km)', type: 'number', half: true },
    ]}
    onSave={(vals: any) => {
      A.deferComponent(d.vehicleId, d.componentId, vals.untilDate || undefined, vals.untilKm ? num(vals.untilKm) : null);
      ui.toast('Alert deferred');
    }}
  />;
}

/** Explicit variant confirmation — prevents silently applying Jupiter 110 schedule to a Jupiter 125. */
export function VariantConfirmDialog({ d, data, onClose }: { d: Extract<Dialog, { kind: 'variant-confirm' }>; data: Data; onClose: () => void }) {
  const ui = useUI();
  const v = data.vehicles.find(x => x.id === d.vehicleId);
  if (!v) return null;
  const [profileId, setProfileId] = useState(v.profileId || 'tvs-jupiter-110-2026');
  const [brakeVariant, setBrakeVariant] = useState(v.brakeVariant || '');
  const chosen = VEHICLE_PROFILES.find(p => p.id === profileId);

  return <Modal
    title={`Confirm variant · ${v.name}`}
    onClose={onClose}
    footer={<>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={() => {
        if (!chosen) return;
        A.confirmVehicleVariant(v.id, chosen.id, chosen.variant, brakeVariant || undefined);
        ui.toast(chosen.schedulePendingVerification ? 'Held pending Jupiter 125 verification' : `Confirmed: ${chosen.variant}`);
        onClose();
      }}><LuCheck size={14} />Confirm Variant</Button>
    </>}
  >
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2.5 rounded-[2px] border border-warn/40 bg-bg p-3 text-xs text-fg">
        <LuTriangleAlert size={15} className="mt-0.5 shrink-0 text-warn" />
        <p className="leading-relaxed text-muted">
          Different variants and model years have distinct maintenance schedules. Confirm the exact model below before activating automated alerts.
        </p>
      </div>
      {VEHICLE_PROFILES.filter(p => p.category === (v.type === 'Motorcycle' ? 'Motorcycle' : 'Scooter') || p.id === v.profileId).map(p => (
        <label key={p.id} className={`flex cursor-pointer items-start justify-between gap-3 rounded-[2px] border p-3 transition-colors ${profileId === p.id ? 'border-accent bg-accent/15' : 'border-line bg-bg/50 hover:bg-raised/60'}`}>
          <div className="flex items-start gap-2.5">
            <input type="radio" name="variantProfile" checked={profileId === p.id} onChange={() => { setProfileId(p.id); setBrakeVariant(''); }} className="mt-1 accent-[var(--color-accent)]" />
            <div>
              <div className="text-sm font-medium text-fg">{p.model} · {p.variant}</div>
              <div className="mt-0.5 font-mono text-[10px] text-muted">{p.engineSpec} · {p.engineOilSpec}</div>
              {p.schedulePendingVerification && <div className="mt-1.5"><Badge tone="warn">Schedule held until verified</Badge></div>}
            </div>
          </div>
        </label>
      ))}
      {chosen?.brakeVariants && chosen.brakeVariants.length > 0 && (
        <div>
          <label className={labelCls}>Fitted brake variant (optional)</label>
          <select className={inputCls} value={brakeVariant} onChange={(e: any) => setBrakeVariant(e.target.value)}>
            <option value="">Not specified</option>
            {chosen.brakeVariants.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </div>
      )}
    </div>
  </Modal>;
}

/** Configurable alert threshold settings. */
export function MaintThresholdsDialog({ onClose }: { onClose: () => void }) {
  const ui = useUI();
  const cur = { ...DEFAULT_MAINT_THRESHOLDS, ...(getSettings().maintThresholds || {}) };
  return <FormModal
    title="Alert thresholds"
    saveLabel="Save thresholds"
    onClose={onClose}
    initial={cur}
    fields={[
      { key: 'upcomingKm', label: 'Upcoming alert (km)', type: 'number', half: true, hint: 'Default: 500 km' },
      { key: 'upcomingDays', label: 'Upcoming alert (days)', type: 'number', half: true, hint: 'Default: 30 days' },
      { key: 'dueSoonKm', label: 'Due soon alert (km)', type: 'number', half: true, hint: 'Default: 100 km' },
      { key: 'dueSoonDays', label: 'Due soon alert (days)', type: 'number', half: true, hint: 'Default: 7 days' },
      { key: 'forecastDays', label: 'Coming Up forecast window (days)', type: 'number', hint: 'Default: 60 days (1–2 months)' },
    ]}
    onSave={(v: any) => {
      setSettings({
        maintThresholds: {
          upcomingKm: Math.max(50, Math.round(num(v.upcomingKm))),
          upcomingDays: Math.max(1, Math.round(num(v.upcomingDays))),
          dueSoonKm: Math.max(10, Math.round(num(v.dueSoonKm))),
          dueSoonDays: Math.max(1, Math.round(num(v.dueSoonDays))),
          forecastDays: Math.max(7, Math.round(num(v.forecastDays))),
        },
      });
      ui.toast('Alert thresholds updated');
    }}
  />;
}
