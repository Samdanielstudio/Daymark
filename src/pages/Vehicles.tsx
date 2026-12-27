import { useState } from 'react';
import { LuCar, LuFileCheck, LuGauge, LuPencil, LuPlus, LuWrench } from 'react-icons/lu';
import * as A from '../core/actions';
import { diffDays, fmtDate, fmtMonth, monthOf, today } from '../core/dates';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { catName } from '../ui/dialogs';
import { Badge, Button, Card, cx, Empty, Stat, Tabs } from '../ui/kit';
import { ReminderRow, reminderState } from '../ui/rows';
import { CategoryList } from './Tasks';

export function Vehicles() {
  const { data } = useStore();
  useSettings();
  const ui = useUI();
  const [picked, setPicked] = useState('');
  const [tab, setTab] = useState('maint');
  const [scope, setScope] = useState('month');
  const v = data.vehicles.find(x => x.id === picked) ?? data.vehicles[0];
  const hasTvs = data.vehicles.some(x => x.id === 'veh-tvs-jupiter') && data.vehicles.some(x => x.id === 'veh-tvs-apache');
  if (!v) return <Card title="No vehicles yet"><Empty action={<div className="flex flex-wrap gap-2">
    <Button variant="primary" onClick={() => ui.open({ kind: 'vehicle' })}><LuPlus />Add vehicle</Button>
    <Button onClick={() => { A.loadTvsPreset(); ui.toast('Loaded TVS Jupiter & Apache RTR 160 4V schedules'); }}>Load TVS Jupiter &amp; Apache 160 4V</Button>
  </div>}>
    Add a car, scooter or bike to track servicing, odometer logs, PUC certificates, fuel and repairs.</Empty></Card>;

  const t = today();
  const year = ui.month.slice(0, 4);
  const logs = data.logs.filter(l => l.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  const shown = scope === 'month' ? logs.filter(l => monthOf(l.date) === ui.month) : scope === 'year' ? logs.filter(l => l.date.startsWith(year)) : logs;
  const openReminders = data.reminders.filter(r => r.vehicleId === v.id && r.status === 'open').sort((a, b) => reminderState(a, data).rank - reminderState(b, data).rank);
  const doneReminders = data.reminders.filter(r => r.vehicleId === v.id && r.status === 'done').sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));

  const odoEntries = data.odometerLogs.filter(o => o.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  const pucs = data.pucCerts.filter(p => p.vehicleId === v.id).sort((a, b) => b.expiryDate.localeCompare(a.expiryDate));
  const latestPuc = pucs[0];
  const pucDays = latestPuc ? diffDays(t, latestPuc.expiryDate) : null;

  const fuel = logs.filter(l => l.litres > 0 && l.odometer > 0).sort((a, b) => a.odometer - b.odometer);
  const distance = fuel.length > 1 ? fuel[fuel.length - 1].odometer - fuel[0].odometer : 0;
  const litres = fuel.slice(1).reduce((n, l) => n + l.litres, 0);
  const total = (xs: typeof logs) => xs.reduce((n, l) => n + l.cost, 0);

  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center gap-2">
      {data.vehicles.map(x => <Button key={x.id} aria-pressed={x.id === v.id} className={cx(x.id === v.id && '!border-accent !bg-accent !text-ink')} onClick={() => setPicked(x.id)}><LuCar size={14} />{x.name}</Button>)}
      <Button variant="quiet" onClick={() => ui.open({ kind: 'vehicle' })}><LuPlus size={14} />Add vehicle</Button>
      {!hasTvs && <Button variant="quiet" onClick={() => { A.loadTvsPreset(); ui.toast('Loaded TVS Jupiter & Apache RTR 160 4V schedules'); }}>Load TVS schedules</Button>}
    </div>

    <Card title={v.name} action={<div className="flex items-center gap-2">
      <Button variant="primary" className="!min-h-8 !text-[10px]" onClick={() => ui.open({ kind: 'odometer', vehicleId: v.id })}><LuGauge size={13} />Update odometer</Button>
      <Button variant="quiet" onClick={() => ui.open({ kind: 'vehicle', id: v.id })}><LuPencil size={13} />Edit profile</Button>
    </div>}>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Registration', v.reg],
          ['Manufacturer', v.manufacturer],
          ['Model', v.model],
          ['Type', v.type],
          ['Purchased', fmtDate(v.purchaseDate)],
          ['Latest Odometer', `${v.odometer.toLocaleString('en-IN')} km`],
        ].map(([l, x]) =>
          <div key={l} className="min-w-0">
            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{l}</dt>
            <dd className="mt-0.5 truncate font-mono text-xs text-fg">{x || '–'}</dd>
          </div>)}
      </dl>
      {v.notes && <p className="mt-3 border-t border-line pt-2 text-xs text-muted">{v.notes}</p>}
    </Card>

    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <Stat label={`Spent · ${fmtMonth(ui.month, true)}`} value={money(total(logs.filter(l => monthOf(l.date) === ui.month)))} />
      <Stat label={`Spent · ${year}`} value={money(total(logs.filter(l => l.date.startsWith(year))))} />
      <Stat label="Total expenditure" value={money(total(logs))} />
      <Stat label="Average mileage" value={litres && distance ? `${(distance / litres).toFixed(1)} km/l` : '–'} hint={litres ? 'From fuel entries' : 'Needs 2 fuel entries'} />
    </div>

    <Tabs value={tab} onChange={setTab} options={[
      ['maint', 'Maintenance & Costs'],
      ['odo', `Odometer Log (${odoEntries.length})`],
      ['puc', `PUC Certificates (${pucs.length})`],
      ['cats', 'Categories'],
    ]} />

    {tab === 'maint' && <>
      <Card title="Maintenance reminders" action={<Button variant="quiet" onClick={() => ui.open({ kind: 'reminder', vehicleId: v.id })}><LuPlus size={13} />New reminder</Button>}>
        {openReminders.length ? <ul>{openReminders.map(r => <ReminderRow key={r.id} r={r} data={data} />)}</ul>
          : <Empty>Set reminders by date, kilometres or both with recurring intervals.</Empty>}
        {doneReminders.length > 0 && <details className="mt-3 border-t border-line pt-2">
          <summary className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">Completed reminders ({doneReminders.length})</summary>
          <ul className="mt-2">{doneReminders.slice(0, 10).map(r => <li key={r.id} className="flex items-center justify-between border-b border-line py-2 text-xs last:border-0">
            <span>{catName(data, r.typeId)}</span>
            <span className="font-mono text-muted">Completed {fmtDate(r.doneAt?.slice(0, 10) || '')}</span>
          </li>)}</ul>
        </details>}
      </Card>

      <Card title="Maintenance & expense history" action={<Button variant="primary" onClick={() => ui.open({ kind: 'log', vehicleId: v.id })}><LuWrench size={13} />Log service</Button>}>
        <Tabs value={scope} onChange={setScope} options={[['month', fmtMonth(ui.month, true)], ['year', year], ['all', 'All time']]} />
        {shown.length ? <ul className="mt-3">{shown.map(l => <li key={l.id} className="border-b border-line last:border-0" data-testid="log-row">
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
          : <Empty>No records {scope === 'all' ? 'yet' : `in ${scope === 'month' ? fmtMonth(ui.month, true) : year}`}.</Empty>}
      </Card>
    </>}

    {tab === 'odo' && <Card title="Odometer log" action={<Button variant="primary" onClick={() => ui.open({ kind: 'odometer', vehicleId: v.id })}><LuGauge size={14} />Add reading</Button>}>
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
          Track odometer readings over time. Updating your odometer automatically evaluates km-based maintenance reminders.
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

    {tab === 'cats' && <CategoryList kind="service" title="Maintenance types" />}
  </div>;
}
