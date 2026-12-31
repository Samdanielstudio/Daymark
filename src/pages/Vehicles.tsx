import { useState } from 'react';
import {
  LuBike,
  LuBookOpen,
  LuCar,
  LuCheck,
  LuFileCheck,
  LuGauge,
  LuPencil,
  LuPlus,
  LuSlidersHorizontal,
  LuTriangleAlert,
  LuWrench,
} from 'react-icons/lu';
import * as A from '../core/actions';
import { diffDays, fmtDate, fmtMonth, monthOf, today } from '../core/dates';
import { evaluateAllVehicles, validateOdometer, type EvaluatedComponent, type VehicleHealthStatus } from '../core/maintenance';
import { canonicalVehicleKey } from '../core/vehicleConsolidate';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { catName } from '../ui/dialogs';
import { Badge, Bar, Button, Card, cx, Empty, Stat, Tabs } from '../ui/kit';
import { ReminderRow, reminderState } from '../ui/rows';
import { CategoryList } from './Tasks';
import { VehicleReference } from './VehicleReference';

const healthTone = (s: VehicleHealthStatus) =>
  s === 'Overdue' ? 'bad' : s === 'Due' || s === 'Upcoming' || s === 'Verify Variant' ? 'warn' : 'good';

const itemTone = (u: EvaluatedComponent['urgency']) =>
  u === 'overdue' ? 'bad' : u === 'due' || u === 'due-soon' || u === 'upcoming' || u === 'inspection' ? 'warn' : 'good';

function OdometerQuickCard({ vehicleId, vehicleName, currentKm, data }: { vehicleId: string; vehicleName: string; currentKm: number; data: any }) {
  const ui = useUI();
  const [raw, setRaw] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'good' | 'warn' | 'bad'; text: string } | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);

  const submit = (forceConfirm = false) => {
    const val = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(val) || val < 0) {
      setFeedback({ tone: 'bad', text: 'Enter a valid odometer reading in kilometres.' });
      return;
    }
    const v = data.vehicles.find((x: any) => x.id === vehicleId);
    if (!v) return;
    const check = validateOdometer(v, val, today(), data, { allowCorrection: forceConfirm });
    if (!check.ok) {
      setNeedsConfirm(false);
      setFeedback({ tone: 'bad', text: check.message });
      return;
    }
    if (check.kind === 'suspicious' && !forceConfirm) {
      setNeedsConfirm(true);
      setFeedback({ tone: 'warn', text: check.message });
      return;
    }
    const { triggered } = A.updateOdometerReading(vehicleId, val, today(), '', { allowCorrection: forceConfirm });
    setRaw('');
    setNeedsConfirm(false);
    const deltaMsg = check.delta > 0 ? `+${check.delta.toLocaleString('en-IN')} km recorded.` : check.delta < 0 ? `Corrected (${check.delta.toLocaleString('en-IN')} km).` : 'Reading matches current odometer.';
    setFeedback({ tone: 'good', text: triggered ? `${deltaMsg} ${triggered} maintenance alert${triggered > 1 ? 's' : ''} active.` : `${deltaMsg} All schedules recalculated.` });
    ui.toast('Odometer updated');
  };

  return <Card title="Update vehicle reading" action={
    <Button variant="quiet" className="!min-h-7 !text-[10px]" onClick={() => ui.open({ kind: 'odometer', vehicleId })}>
      <LuPencil size={12} />Correct / backdate
    </Button>
  }>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
          <span>{vehicleName}</span>
          <span>Current: <strong className="text-fg">{currentKm.toLocaleString('en-IN')} km</strong></span>
        </div>
        <input
          type="number"
          min={0}
          inputMode="decimal"
          aria-label={`Enter kilometres for ${vehicleName}`}
          placeholder="Enter kilometres"
          value={raw}
          onChange={(e: any) => { setRaw(e.target.value); setNeedsConfirm(false); if (feedback) setFeedback(null); }}
          onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); submit(needsConfirm); } }}
          className="min-h-11 w-full rounded-[2px] border border-line bg-bg px-3 font-mono text-base tabular-nums text-fg outline-none focus:border-accent"
        />
      </div>
      <div className="flex gap-2">
        <Button variant="primary" className="!min-h-11 shrink-0" onClick={() => submit(false)}>
          <LuGauge size={15} />Update Reading
        </Button>
        {needsConfirm && <Button variant="stone" className="!min-h-11 shrink-0" onClick={() => submit(true)}>
          Confirm Jump
        </Button>}
      </div>
    </div>
    {feedback && <p role="status" className={cx('mt-2.5 font-mono text-[11px]',
      feedback.tone === 'bad' ? 'text-bad' : feedback.tone === 'warn' ? 'text-warn' : 'text-accent-strong')}>
      {feedback.text}
    </p>}
  </Card>;
}

export function Vehicles() {
  const { data } = useStore();
  const settings = useSettings();
  const ui = useUI();
  const [picked, setPicked] = useState('');
  const [tab, setTab] = useState<'overview' | 'fuel' | 'history' | 'odo' | 'puc' | 'insurance' | 'cats'>('overview');
  const [scope, setScope] = useState<'month' | 'year' | 'all'>('all');
  const [showRef, setShowRef] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [insFrom, setInsFrom] = useState('');
  const [insTill, setInsTill] = useState('');
  const [insNote, setInsNote] = useState('');
  const [petrolPrice, setPetrolPrice] = useState(() => {
    try { return localStorage.getItem('daymark:petrolPrice') || '102'; } catch { return '102'; }
  });
  const [fuelDate, setFuelDate] = useState(today());
  const [fuelAmount, setFuelAmount] = useState('');
  const [fuelLitres, setFuelLitres] = useState('');
  const [fuelOdo, setFuelOdo] = useState('');
  const [fuelVendor, setFuelVendor] = useState('');

  const hasTvs = data.vehicles.some(x => canonicalVehicleKey(x) === 'profile:tvs-apache-rtr-160-4v')
    && data.vehicles.some(x => canonicalVehicleKey(x) === 'profile:tvs-jupiter');

  if (!data.vehicles.length) {
    return <Card title="No vehicles yet"><Empty action={<div className="flex flex-wrap gap-2">
      <Button variant="primary" onClick={() => ui.open({ kind: 'vehicle' })}><LuPlus />Add vehicle</Button>
      <Button onClick={() => { A.loadTvsPreset(); ui.toast('Loaded TVS Apache RTR 160 4V & TVS Jupiter profiles'); }}>Load TVS Apache &amp; Jupiter</Button>
    </div>}>
      Add your motorcycle or scooter to track odometer readings, manufacturer-specific maintenance schedules, service history, and component replacements.
    </Empty></Card>;
  }

  const evaluations = evaluateAllVehicles(data, settings.maintThresholds);
  const ev = evaluations.find(e => e.vehicle.id === picked) ?? evaluations[0];
  const v = ev.vehicle;
  const profile = ev.profile;

  if (showRef) {
    return <VehicleReference ev={ev} onBack={() => setShowRef(false)} />;
  }

  const t = today();
  const year = ui.month.slice(0, 4);
  const logs = data.logs.filter(l => l.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  const shownLogs = scope === 'month' ? logs.filter(l => monthOf(l.date) === ui.month) : scope === 'year' ? logs.filter(l => l.date.startsWith(year)) : logs;
  const openReminders = data.reminders.filter(r => r.vehicleId === v.id && r.status === 'open').sort((a, b) => reminderState(a, data).rank - reminderState(b, data).rank);
  const odoEntries = data.odometerLogs.filter(o => o.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  const pucs = data.pucCerts.filter(p => p.vehicleId === v.id).sort((a, b) => b.expiryDate.localeCompare(a.expiryDate));
  const latestPuc = pucs[0];
  const pucDays = latestPuc ? diffDays(t, latestPuc.expiryDate) : null;

  const totalCost = logs.reduce((n, l) => n + l.cost, 0) + ev.serviceHistory.reduce((n, s) => n + s.cost, 0);
  const fuel = logs.filter(l => l.litres > 0 && l.odometer > 0).sort((a, b) => a.odometer - b.odometer);
  const distance = fuel.length > 1 ? fuel[fuel.length - 1].odometer - fuel[0].odometer : 0;
  const litres = fuel.slice(1).reduce((n, l) => n + l.litres, 0);
  const forecastDays = settings.maintThresholds?.forecastDays ?? 60;
  const deferredItems = ev.components.filter(c => c.deferred);

  return <div className="flex flex-col gap-3">
    {/* Header Actions */}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => ui.open({ kind: 'vehicle' })}><LuPlus size={14} />Add vehicle</Button>
        {!hasTvs && <Button onClick={() => { A.loadTvsPreset(); ui.toast('Loaded TVS Apache RTR 160 4V & TVS Jupiter profiles'); }}>Load TVS profiles</Button>}
      </div>
      <Button variant="quiet" onClick={() => ui.open({ kind: 'maint-thresholds' })}><LuSlidersHorizontal size={14} />Alert thresholds</Button>
    </div>

    {/* Minimal Vehicle Cards Grid */}
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
      {evaluations.map(item => {
        const active = item.vehicle.id === v.id;
        return <article
          key={item.vehicle.id}
          role="button"
          tabIndex={0}
          onClick={() => { setPicked(item.vehicle.id); setTab('overview'); }}
          onKeyDown={(e: any) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(item.vehicle.id); setTab('overview'); } }}
          className={cx(
            'flex min-w-0 cursor-pointer flex-col justify-between rounded-[2px] border p-4 transition-colors sm:p-5',
            active ? 'border-accent bg-surface' : 'border-line bg-surface/80 hover:border-muted/60',
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {(() => {
                  const kind = (item.profile?.category || item.vehicle.type || '').toLowerCase();
                  const Icon = kind.includes('car') ? LuCar : LuBike;
                  return <Icon size={15} className={active ? 'text-accent-strong' : 'text-muted'} />;
                })()}
                <h2 className="truncate text-base font-medium text-fg">{item.vehicle.name}</h2>
              </div>
              <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                {[item.vehicle.reg, item.profile?.category || item.vehicle.type, item.vehicle.variant || item.profile?.variant].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Badge tone={healthTone(item.overallStatus)}>{item.overallStatus}</Badge>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Current odometer</div>
              <div className="mt-0.5 font-mono text-2xl font-medium tabular-nums text-fg">
                {item.currentOdometer.toLocaleString('en-IN')} <span className="text-xs text-muted">km</span>
              </div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Last service</div>
              <div className="mt-1 font-mono text-xs text-fg">
                {item.lastService ? `${fmtDate(item.lastService.date)} · ${item.lastService.odometer.toLocaleString('en-IN')} km` : 'Not recorded'}
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[11px]">
              <span className="truncate text-muted">
                {item.nextService ? `Next: ${item.nextService.label}` : (item.needsVariantConfirmation || item.schedulePendingVerification ? 'Variant confirmation required' : 'No active schedule')}
              </span>
              {item.nextService && (
                <span className="shrink-0 tabular-nums text-fg">
                  {item.nextService.remainingKm !== null ? (item.nextService.remainingKm < 0 ? `${Math.abs(item.nextService.remainingKm).toLocaleString('en-IN')} km overdue` : `${item.nextService.remainingKm.toLocaleString('en-IN')} km left`) : ''}
                </span>
              )}
            </div>
            {item.nextService && <Bar value={item.nextService.progress} max={1} tone={item.nextService.urgency === 'overdue' ? 'stone' : 'accent'} />}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button
              variant={active ? 'primary' : 'ghost'}
              className="!min-h-8 !text-[10px]"
              onClick={() => { setPicked(item.vehicle.id); setTab('overview'); }}
            >
              View Maintenance
            </Button>
            {item.nextService?.dueDate && (
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                Due {fmtDate(item.nextService.dueDate)}
              </span>
            )}
          </div>
        </article>;
      })}
    </div>

    {/* Variant Verification Gate (strictly enforces Jupiter 110 vs 125 separation) */}
    {(ev.needsVariantConfirmation || ev.schedulePendingVerification) && (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-warn/60 bg-surface p-4">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <LuTriangleAlert size={18} className="mt-0.5 shrink-0 text-warn" />
          <div>
            <div className="font-mono text-xs font-medium uppercase tracking-[0.1em] text-warn">
              {ev.schedulePendingVerification ? 'Schedule Held Pending Verification' : 'Confirm Vehicle Variant'}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-fg/90">{ev.verificationMessage}</p>
          </div>
        </div>
        <Button variant="primary" onClick={() => ui.open({ kind: 'variant-confirm', vehicleId: v.id })}>
          Confirm Variant
        </Button>
      </div>
    )}

    {/* Selected Vehicle Action Bar */}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-fg">{v.name}</h3>
        {profile && <Badge>{profile.engineOilSpec.split(',')[0]}</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => ui.open({ kind: 'service-event', vehicleId: v.id })}>
          <LuWrench size={14} />Record Service
        </Button>
        <Button onClick={() => setShowRef(true)}>
          <LuBookOpen size={14} />View All Maintenance Data
        </Button>
        <Button variant="quiet" onClick={() => ui.open({ kind: 'vehicle', id: v.id })}>
          <LuPencil size={13} />Edit Profile
        </Button>
      </div>
    </div>

    <Tabs
      value={tab}
      onChange={setTab}
      options={[
        ['overview', 'General Service'],
        ['fuel', 'Fuel Log'],
        ['history', `History (${ev.serviceHistory.length + logs.length})`],
        ['odo', `Odometer Log (${odoEntries.length})`],
        ['puc', `PUC (${pucs.length})`],
        ['insurance', 'Insurance'],
        ['cats', 'Categories'],
      ]}
    />

    {tab === 'overview' && <>
      {/* Primary user interaction: Enter latest odometer reading */}
      <OdometerQuickCard key={v.id} vehicleId={v.id} vehicleName={v.name} currentKm={ev.currentOdometer} data={data} />

      {/* Single Expandable Upcoming General Service Package */}
      <Card
        title="Upcoming General Service"
        action={ev.nextService && <Badge tone={healthTone(ev.nextService.statusLabel)}>{ev.nextService.statusLabel}</Badge>}
      >
        {!profile ? (
          <Empty action={<Button onClick={() => ui.open({ kind: 'vehicle', id: v.id })}>Link maintenance profile</Button>}>
            Link this vehicle to a backend maintenance profile to get automatic odometer and time-based service schedules.
          </Empty>
        ) : (ev.needsVariantConfirmation || ev.schedulePendingVerification) ? (
          <Empty action={<Button variant="primary" onClick={() => ui.open({ kind: 'variant-confirm', vehicleId: v.id })}>Confirm variant</Button>}>
            Service schedule is paused until the exact model variant is confirmed.
          </Empty>
        ) : !ev.nextService ? (
          <div className="flex items-center gap-2.5 py-2 text-sm text-fg">
            <LuCheck size={16} className="shrink-0 text-accent-strong" />
            <span>Your vehicle is currently up to date. No upcoming service scheduled.</span>
          </div>
        ) : (() => {
          const ns = ev.nextService;
          const pkgItems = ev.components.filter(c => c.followsServiceSchedule || (ns.dueKm !== null && c.nextDueOdometer !== null && c.nextDueOdometer <= ns.dueKm && !c.isRoutineReminder));
          const doneInPkg = pkgItems.filter(c => c.lastServiceOdometer !== null && ns.startKm !== null && c.lastServiceOdometer >= ns.startKm && c.lastServiceDate >= ns.startDate).length;
          return <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3 rounded-[2px] border border-line bg-bg/60 p-3 sm:grid-cols-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Next Service</div>
                <div className="mt-0.5 text-sm font-medium text-fg">{ns.label}</div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Target</div>
                <div className="mt-0.5 font-mono text-sm font-medium tabular-nums text-fg">{ns.dueKm !== null ? `${ns.dueKm.toLocaleString('en-IN')} km` : '–'}</div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Remaining</div>
                <div className={cx('mt-0.5 font-mono text-sm font-medium tabular-nums', ns.remainingKm !== null && ns.remainingKm < 0 ? 'text-bad' : 'text-fg')}>
                  {ns.remainingKm !== null ? (ns.remainingKm < 0 ? `${Math.abs(ns.remainingKm).toLocaleString('en-IN')} km overdue` : `${ns.remainingKm.toLocaleString('en-IN')} km`) : '–'}
                </div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Or By Date</div>
                <div className="mt-0.5 font-mono text-sm text-fg">{ns.dueDate ? fmtDate(ns.dueDate) : '–'}</div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                <span>Service Checklist Progress</span>
                <span className="tabular-nums text-fg">{doneInPkg} of {pkgItems.length} completed</span>
              </div>
              <Bar value={ns.progress} max={1} tone={ns.urgency === 'overdue' ? 'stone' : 'accent'} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={checklistOpen}
                onClick={() => setChecklistOpen(o => !o)}
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent-strong hover:underline"
              >
                {checklistOpen ? 'Hide service checklist ▲' : `Show service checklist (${pkgItems.length}) ▼`}
              </button>
              <div className="flex flex-wrap gap-2">
                <Button variant="quiet" className="!min-h-8 !text-[10px]" onClick={() => setTab('history')}>View Maintenance History</Button>
                <Button variant="primary" className="!min-h-8 !text-[10px]" onClick={() => ui.open({
                  kind: 'service-event',
                  vehicleId: v.id,
                  prefillMilestoneId: ns.milestoneId,
                })}><LuCheck size={12} />Mark General Service Completed</Button>
              </div>
            </div>

            {checklistOpen && (
              <ul className="divide-y divide-line border-t border-line pt-1">
                {pkgItems.map(item => (
                  <li key={item.componentId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-fg">{item.componentName}</span>
                        <Badge tone={item.isReplacement ? 'warn' : 'plain'}>{item.actionLabel}</Badge>
                      </div>
                      <div className="mt-0.5 text-xs text-muted">{item.ruleText}</div>
                    </div>
                    <Button variant="quiet" className="!min-h-7 !px-2 !text-[10px]" onClick={() => ui.open({
                      kind: 'component-action',
                      vehicleId: v.id,
                      componentId: item.componentId,
                      name: item.componentName,
                      defaultAction: item.action,
                    })}>Record</Button>
                  </li>
                ))}
              </ul>
            )}

            {deferredItems.length > 0 && (
              <details className="border-t border-line pt-2.5">
                <summary className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                  Deferred items ({deferredItems.length})
                </summary>
                <ul className="mt-2 divide-y divide-line/60">
                  {deferredItems.map(d => <li key={d.componentId} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <span className="text-muted">
                      {d.componentName} · snoozed until {[d.deferredUntilDate && fmtDate(d.deferredUntilDate), d.deferredUntilKm && `${d.deferredUntilKm.toLocaleString('en-IN')} km`].filter(Boolean).join(' / ')}
                    </span>
                    <Button variant="quiet" className="!min-h-7 !px-2 !text-[10px]" onClick={() => { A.clearComponentDeferral(v.id, d.componentId); ui.toast('Alert restored'); }}>
                      Restore
                    </Button>
                  </li>)}
                </ul>
              </details>
            )}
          </div>;
        })()}
      </Card>

      {/* Compact Stats Row */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Next scheduled service" value={ev.nextService?.dueKm ? `${ev.nextService.dueKm.toLocaleString('en-IN')} km` : '–'} hint={ev.nextService?.dueDate ? `or ${fmtDate(ev.nextService.dueDate)}` : 'Verify schedule'} />
        <Stat label="Total expenditure" value={money(totalCost)} />
        <Stat label="Average mileage" value={litres && distance ? `${(distance / litres).toFixed(1)} km/l` : '–'} hint={litres ? 'From fuel entries' : 'Needs 2 fuel entries'} />
        <Stat label="PUC status" value={latestPuc ? (pucDays! < 0 ? 'Expired' : `${pucDays}d left`) : '–'} tone={latestPuc ? (pucDays! < 0 ? 'bad' : pucDays! <= 30 ? 'warn' : 'good') : undefined} hint={latestPuc ? `Expires ${fmtDate(latestPuc.expiryDate)}` : 'No PUC added'} />
      </div>
    </>}

    {tab === 'fuel' && (() => {
      const priceNum = Number(petrolPrice) || 0;
      const fuelCatId = data.categories.find(c => c.kind === 'service' && c.name.toLowerCase().includes('fuel'))?.id || 'service-fuel';
      const fuelEntries = logs.filter(l => l.typeId === fuelCatId || l.litres > 0).sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
      const totalFuelSpent = fuelEntries.reduce((n, l) => n + l.cost, 0);
      const totalLitres = fuelEntries.reduce((n, l) => n + l.litres, 0);
      const inputCls = 'min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 font-mono text-xs text-fg outline-none focus:border-accent';

      const handleAmountChange = (val: string) => {
        setFuelAmount(val);
        const amt = Number(val);
        if (priceNum > 0 && Number.isFinite(amt) && amt > 0) setFuelLitres((amt / priceNum).toFixed(2));
        else setFuelLitres('');
      };
      const handlePriceChange = (val: string) => {
        setPetrolPrice(val);
        try { localStorage.setItem('daymark:petrolPrice', val); } catch { /* ignore */ }
        const p = Number(val);
        const amt = Number(fuelAmount);
        if (p > 0 && Number.isFinite(amt) && amt > 0) setFuelLitres((amt / p).toFixed(2));
      };
      const saveFuel = () => {
        const amt = Number(fuelAmount) || 0;
        const lit = Number(fuelLitres) || (priceNum > 0 ? amt / priceNum : 0);
        if (!amt && !lit) { ui.toast('Enter amount paid or litres'); return; }
        A.saveLog({
          id: A.uid(),
          vehicleId: v.id,
          typeId: fuelCatId,
          date: fuelDate || today(),
          odometer: Number(fuelOdo) || v.odometer || 0,
          cost: amt || Number((lit * priceNum).toFixed(2)),
          litres: Number(lit.toFixed(2)),
          vendor: fuelVendor.trim(),
          notes: priceNum > 0 ? `Petrol ₹${priceNum.toFixed(2)}/L` : '',
        });
        setFuelAmount('');
        setFuelLitres('');
        setFuelOdo('');
        setFuelVendor('');
        ui.toast('Fuel entry logged · added to Finance');
      };

      return <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <Stat label="Fuel spent" value={money(totalFuelSpent)} />
          <Stat label="Total litres" value={`${totalLitres.toFixed(1)} L`} />
          <Stat label="Avg mileage" value={litres && distance ? `${(distance / litres).toFixed(1)} km/l` : '–'} hint={litres ? 'From odometer entries' : 'Needs 2 entries with km'} />
        </div>

        <Card title={`Add Fuel · ${v.name}`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Petrol price (₹/L)</label>
              <input type="number" min={0} step="any" className={inputCls} value={petrolPrice} onChange={(e: any) => handlePriceChange(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Amount paid (₹)</label>
              <input type="number" min={0} step="any" placeholder="e.g. 500" className={inputCls} value={fuelAmount} onChange={(e: any) => handleAmountChange(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Litres (auto)</label>
              <input type="number" min={0} step="any" placeholder="0.00" className={inputCls} value={fuelLitres} onChange={(e: any) => setFuelLitres(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Date</label>
              <input type="date" className={inputCls} value={fuelDate} onChange={(e: any) => setFuelDate(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Odometer (km)</label>
              <input type="number" min={0} placeholder={String(v.odometer || 0)} className={inputCls} value={fuelOdo} onChange={(e: any) => setFuelOdo(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Pump / Note</label>
              <input className={inputCls} placeholder="Optional" value={fuelVendor} onChange={(e: any) => setFuelVendor(e.target.value)} />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button variant="primary" className="!min-h-9 !text-[10px]" onClick={saveFuel}><LuPlus size={13} />Save Fuel Entry</Button>
          </div>
        </Card>

        <Card title={`Fuel history (${fuelEntries.length})`}>
          {fuelEntries.length ? <ul className="divide-y divide-line">{fuelEntries.map(l => (
            <li key={l.id}>
              <button type="button" className="flex w-full items-center justify-between gap-3 py-2.5 text-left" onClick={() => ui.open({ kind: 'log', id: l.id })}>
                <div className="min-w-0">
                  <div className="font-mono text-sm font-medium text-fg">{l.litres ? `${l.litres} L` : 'Fuel'}{l.vendor ? ` · ${l.vendor}` : ''}</div>
                  <div className="font-mono text-[11px] text-muted">
                    {fmtDate(l.date)}{l.odometer ? ` · ${l.odometer.toLocaleString('en-IN')} km` : ''}{l.notes ? ` · ${l.notes}` : ''}
                  </div>
                </div>
                <span className="font-mono text-sm tabular-nums text-fg">{money(l.cost)}</span>
              </button>
            </li>
          ))}</ul> : <Empty>No fuel entries logged for {v.name} yet.</Empty>}
        </Card>
      </div>;
    })()}

    {tab === 'history' && <>
      <Card title="Permanent service history" action={<Button variant="primary" onClick={() => ui.open({ kind: 'service-event', vehicleId: v.id })}><LuWrench size={13} />Record Service</Button>}>
        {ev.serviceHistory.length ? (
          <ul className="divide-y divide-line">
            {ev.serviceHistory.map(se => (
              <li key={se.id}>
                <button type="button" className="flex w-full items-start justify-between gap-3 py-3 text-left" onClick={() => ui.open({ kind: 'service-event', vehicleId: v.id, id: se.id })}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-fg">
                        {se.generalServiceCompleted ? (se.serviceMilestoneLabel || 'General service') : (se.otherWork || 'Component service')}
                      </span>
                      {se.generalServiceCompleted && <Badge tone="good">General service</Badge>}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-muted">
                      {fmtDate(se.date)} · {se.odometer.toLocaleString('en-IN')} km{se.serviceCenter ? ` · ${se.serviceCenter}` : ''}
                    </div>
                    {se.completedComponents.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {se.completedComponents.map(cid => {
                          const cName = profile?.components.find(c => c.id === cid)?.name
                            ?? profile?.trackedReplacements.find(c => c.componentId === cid)?.name
                            ?? cid;
                          return <span key={cid} className="rounded-[2px] border border-line bg-bg px-1.5 py-0.5 font-mono text-[9px] text-muted">{cName}</span>;
                        })}
                      </div>
                    )}
                    {se.notes && <p className="mt-1 text-xs text-muted">{se.notes}</p>}
                  </div>
                  <span className="shrink-0 font-mono text-sm tabular-nums text-fg">{se.cost ? money(se.cost) : '–'}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <Empty action={<Button onClick={() => ui.open({ kind: 'service-event', vehicleId: v.id })}>Record first service</Button>}>
          No structured service events recorded yet. Completed services permanently update only the confirmed components.
        </Empty>}
      </Card>

      <Card title="Fuel & other expense logs" action={<Button onClick={() => ui.open({ kind: 'log', vehicleId: v.id })}><LuPlus size={13} />Log fuel / expense</Button>}>
        <Tabs value={scope} onChange={setScope} options={[['all', 'All time'], ['year', year], ['month', fmtMonth(ui.month, true)]]} />
        {shownLogs.length ? <ul className="mt-3">{shownLogs.map(l => <li key={l.id} className="border-b border-line last:border-0" data-testid="log-row">
          <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => ui.open({ kind: 'log', id: l.id })}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{catName(data, l.typeId)}{l.vendor && <span className="text-muted"> · {l.vendor}</span>}</span>
              {l.description && <span className="block truncate text-xs text-fg/80">{l.description}</span>}
              <span className="block font-mono text-[11px] text-muted">
                {fmtDate(l.date)}{l.odometer ? ` · ${l.odometer.toLocaleString('en-IN')} km` : ''}{l.litres ? ` · ${l.litres} L` : ''}{l.notes && ` · ${l.notes}`}
              </span>
            </span>
            <span className="font-mono text-sm tabular-nums">{money(l.cost)}</span>
          </button>
        </li>)}</ul>
          : <Empty>No fuel or expense logs {scope === 'all' ? 'yet' : `in ${scope === 'month' ? fmtMonth(ui.month, true) : year}`}.</Empty>}
      </Card>

      {openReminders.length > 0 && (
        <Card title="Custom manual reminders" action={<Button variant="quiet" onClick={() => ui.open({ kind: 'reminder', vehicleId: v.id })}><LuPlus size={13} />New reminder</Button>}>
          <ul>{openReminders.map(r => <ReminderRow key={r.id} r={r} data={data} />)}</ul>
        </Card>
      )}
    </>}

    {tab === 'odo' && <Card title="Odometer log" action={<Button variant="primary" onClick={() => ui.open({ kind: 'odometer', vehicleId: v.id })}><LuGauge size={14} />Add / correct reading</Button>}>
      {odoEntries.length ? <ul>{odoEntries.map((o, idx) => {
        const prev = odoEntries[idx + 1];
        const delta = prev ? o.odometer - prev.odometer : null;
        return <li key={o.id} className="border-b border-line last:border-0">
          <button type="button" className="flex w-full items-center justify-between gap-3 py-2.5 text-left" onClick={() => ui.open({ kind: 'odometer', id: o.id })}>
            <div className="min-w-0">
              <div className="font-mono text-sm font-medium tabular-nums">{o.odometer.toLocaleString('en-IN')} km</div>
              <div className="font-mono text-[11px] text-muted">{fmtDate(o.date)}{o.notes && ` · ${o.notes}`}</div>
            </div>
            {delta !== null && <Badge tone={delta >= 0 ? 'good' : 'warn'}>{delta >= 0 ? `+${delta.toLocaleString('en-IN')} km` : `${delta.toLocaleString('en-IN')} km`}</Badge>}
          </button>
        </li>;
      })}</ul>
        : <Empty action={<Button onClick={() => ui.open({ kind: 'odometer', vehicleId: v.id })}>Log first reading</Button>}>
          Track odometer readings over time. Every update automatically recalculates service milestones and component alerts.
        </Empty>}
    </Card>}

    {tab === 'puc' && <Card title="PUC certificates" action={<Button variant="primary" onClick={() => ui.open({ kind: 'puc', vehicleId: v.id })}><LuFileCheck size={14} />Add PUC</Button>}>
      {latestPuc && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-line bg-bg p-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Current PUC Status</div>
          <div className="mt-1 font-mono text-sm text-fg">Cert #{latestPuc.certNumber} · Expires {fmtDate(latestPuc.expiryDate)}</div>
        </div>
        <Badge tone={pucDays! < 0 ? 'bad' : pucDays! <= 30 ? 'warn' : 'good'}>
          {pucDays! < 0 ? `Expired (${-pucDays!}d ago)` : pucDays! <= 30 ? `Expiring in ${pucDays!}d` : 'Valid'}
        </Badge>
      </div>}
      {pucs.length ? <ul>{pucs.map(p => {
        const d = diffDays(t, p.expiryDate);
        const tone = d < 0 ? 'bad' : d <= 30 ? 'warn' : 'good';
        const label = d < 0 ? 'Expired' : d <= 30 ? 'Expiring soon' : 'Valid';
        return <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2.5 last:border-0">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ui.open({ kind: 'puc', id: p.id })}>
            <div className="font-mono text-sm font-medium">#{p.certNumber}</div>
            <div className="font-mono text-[11px] text-muted">Issued {fmtDate(p.issueDate)} · Expires {fmtDate(p.expiryDate)}{p.notes && ` · ${p.notes}`}</div>
          </button>
          <div className="flex items-center gap-2">
            {p.fileData && <a href={p.fileData} download={p.fileName || `puc-${p.certNumber}`} className="font-mono text-[11px] uppercase tracking-wider text-accent-strong hover:underline">View file</a>}
            <Badge tone={tone}>{label}</Badge>
          </div>
        </li>;
      })}</ul>
        : <Empty action={<Button onClick={() => ui.open({ kind: 'puc', vehicleId: v.id })}>Add PUC certificate</Button>}>
          No PUC certificates recorded for {v.name}.
        </Empty>}
    </Card>}

    {tab === 'insurance' && (() => {
      const insCatId = 'service-insurance-renewal';
      const insPolicies = data.reminders
        .filter(r => r.vehicleId === v.id && r.typeId === insCatId && r.status === 'open')
        .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
      const parseFrom = (notes?: string) => notes?.match(/From:\s*(\d{4}-\d{2}-\d{2})/)?.[1] || '';
      const cleanNote = (notes?: string) => (notes || '').replace(/From:\s*\d{4}-\d{2}-\d{2}\s*·?\s*/, '').trim();
      const saveIns = () => {
        if (!insTill) { ui.toast('Select a Till date'); return; }
        const noteText = [insFrom ? `From: ${insFrom}` : '', insNote.trim()].filter(Boolean).join(' · ');
        A.saveReminder({
          id: A.uid(),
          vehicleId: v.id,
          typeId: insCatId,
          dueDate: insTill,
          dueKm: 0,
          everyMonths: 12,
          everyKm: 0,
          notes: noteText,
          status: 'open',
        });
        setInsFrom('');
        setInsTill('');
        setInsNote('');
        ui.toast('Insurance policy added');
      };
      const inputCls = 'min-h-10 w-full rounded-[2px] border border-line bg-bg px-3 font-mono text-xs text-fg outline-none focus:border-accent';
      return <div className="flex flex-col gap-3">
        <Card title={`Insurance policies (${insPolicies.length})`}>
          {insPolicies.length ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {insPolicies.map(p => {
                const fromDate = parseFrom(p.notes);
                const label = cleanNote(p.notes) || 'Insurance policy';
                const d = p.dueDate ? diffDays(t, p.dueDate) : null;
                return <article key={p.id} className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-bg p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-fg">{label}</div>
                      <div className="mt-1 font-mono text-xs text-muted">
                        {fromDate ? `${fmtDate(fromDate)} → ` : 'Till '}{fmtDate(p.dueDate)}
                      </div>
                    </div>
                    <Badge tone={d !== null && d < 0 ? 'bad' : d !== null && d <= 30 ? 'warn' : 'good'}>
                      {d !== null && d < 0 ? `Expired (${-d}d ago)` : d !== null && d <= 30 ? `Renew in ${d}d` : `Valid (${d ?? 0}d left)`}
                    </Badge>
                  </div>
                  <div className="mt-3 flex justify-end gap-2">
                    <Button variant="quiet" className="!min-h-7 !px-2 !text-[10px]" onClick={() => ui.open({ kind: 'reminder', id: p.id })}>Edit</Button>
                    <Button variant="danger" className="!min-h-7 !px-2 !text-[10px]" onClick={() => { A.deleteReminder(p.id); ui.toast('Insurance removed'); }}>Remove</Button>
                  </div>
                </article>;
              })}
            </div>
          ) : <Empty>No insurance policies added for {v.name} yet.</Empty>}
        </Card>

        <Card title="Add insurance policy">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">From date</label>
              <input type="date" className={inputCls} value={insFrom} onChange={(e: any) => setInsFrom(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Till date (renew before) *</label>
              <input type="date" className={inputCls} value={insTill} onChange={(e: any) => setInsTill(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Insurer / Type / Policy # (optional)</label>
              <input className={inputCls} placeholder="e.g. Acko Own Damage / Third-Party #12345" value={insNote} onChange={(e: any) => setInsNote(e.target.value)} />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button variant="primary" className="!min-h-9 !text-[10px]" onClick={saveIns}><LuPlus size={13} />Add Insurance Policy</Button>
          </div>
        </Card>
      </div>;
    })()}

    {tab === 'cats' && <CategoryList kind="service" title="Maintenance types" />}
  </div>;
}
