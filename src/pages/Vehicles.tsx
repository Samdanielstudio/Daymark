import { useState } from 'react';
import { LuCar, LuPencil, LuPlus } from 'react-icons/lu';
import { fmtDate, fmtMonth, monthOf } from '../core/dates';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { catName } from '../ui/dialogs';
import { Button, Card, cx, Empty, Stat, Tabs } from '../ui/kit';
import { ReminderRow, reminderState } from '../ui/rows';
import { CategoryList } from './Tasks';

export function Vehicles() {
  const { data } = useStore();
  useSettings();
  const ui = useUI();
  const [picked, setPicked] = useState('');
  const [scope, setScope] = useState('month');
  const v = data.vehicles.find(x => x.id === picked) ?? data.vehicles[0];
  if (!v) return <Card title="No vehicles yet"><Empty action={<Button variant="primary" onClick={() => ui.open({ kind: 'vehicle' })}><LuPlus />Add vehicle</Button>}>
    Add a car, scooter or bike to track servicing, insurance, PUC, fuel and repairs.</Empty></Card>;

  const logs = data.logs.filter(l => l.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  const shown = scope === 'month' ? logs.filter(l => monthOf(l.date) === ui.month) : logs;
  const reminders = data.reminders.filter(r => r.vehicleId === v.id && r.status === 'open').sort((a, b) => reminderState(a, data).rank - reminderState(b, data).rank);
  const fuel = logs.filter(l => l.litres > 0 && l.odometer > 0).sort((a, b) => a.odometer - b.odometer);
  const distance = fuel.length > 1 ? fuel[fuel.length - 1].odometer - fuel[0].odometer : 0;
  const litres = fuel.slice(1).reduce((n, l) => n + l.litres, 0);
  const total = (xs: typeof logs) => xs.reduce((n, l) => n + l.cost, 0);

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center gap-2">
      {data.vehicles.map(x => <Button key={x.id} aria-pressed={x.id === v.id} className={cx(x.id === v.id && '!border-accent !text-accent')} onClick={() => setPicked(x.id)}><LuCar />{x.name}</Button>)}
      <Button variant="quiet" onClick={() => ui.open({ kind: 'vehicle' })}><LuPlus />Add vehicle</Button>
    </div>
    <Card title={v.name} action={<Button variant="quiet" onClick={() => ui.open({ kind: 'vehicle', id: v.id })}><LuPencil />Edit</Button>}>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[['Registration', v.reg], ['Type', v.type], ['Purchased', fmtDate(v.purchaseDate)], ['Odometer', `${v.odometer.toLocaleString('en-IN')} km`]].map(([l, x]) =>
          <div key={l} className="min-w-0"><dt className="text-xs text-muted">{l}</dt><dd className="truncate">{x || '–'}</dd></div>)}
      </dl>
      {v.notes && <p className="mt-3 text-sm text-muted">{v.notes}</p>}
    </Card>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <Stat label={`Spent in ${fmtMonth(ui.month, true)}`} value={money(total(logs.filter(l => monthOf(l.date) === ui.month)))} />
      <Stat label="Spent in total" value={money(total(logs))} />
      <Stat label="Average mileage" value={litres && distance ? `${(distance / litres).toFixed(1)} km/l` : '–'} hint={litres ? 'From fuel entries' : 'Needs 2 fuel entries with odometer'} />
    </div>
    <Card title="Reminders" action={<Button variant="quiet" onClick={() => ui.open({ kind: 'reminder', vehicleId: v.id })}><LuPlus />New reminder</Button>}>
      {reminders.length ? <ul>{reminders.map(r => <ReminderRow key={r.id} r={r} data={data} />)}</ul>
        : <Empty>Set reminders by date, kilometres or both: service, oil, tyres, battery, insurance, PUC.</Empty>}
    </Card>
    <Card title="Service, fuel and repair history" action={<Button onClick={() => ui.open({ kind: 'log', vehicleId: v.id })}><LuPlus />Log</Button>}>
      <Tabs value={scope} onChange={setScope} options={[['month', fmtMonth(ui.month, true)], ['all', 'All time']]} />
      {shown.length ? <ul className="mt-2">{shown.map(l => <li key={l.id} className="border-b border-line last:border-0" data-testid="log-row">
        <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => ui.open({ kind: 'log', id: l.id })}>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm">{catName(data, l.typeId)}{l.vendor && <span className="text-muted"> · {l.vendor}</span>}</span>
            <span className="block text-xs text-muted">{fmtDate(l.date)}{l.odometer ? ` · ${l.odometer.toLocaleString('en-IN')} km` : ''}{l.litres ? ` · ${l.litres} L` : ''}{l.notes && ` · ${l.notes}`}</span></span>
          <span className="text-sm tabular-nums">{money(l.cost)}</span></button></li>)}</ul>
        : <Empty>No records {scope === 'month' ? 'in this month' : 'yet'}.</Empty>}
    </Card>
    <CategoryList kind="service" title="Maintenance types" />
  </div>;
}
