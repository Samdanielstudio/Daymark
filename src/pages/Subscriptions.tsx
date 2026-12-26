import { LuPencil, LuPlus } from 'react-icons/lu';
import * as A from '../core/actions';
import { fmtDate, fmtMonth, today } from '../core/dates';
import { itemsBetween, itemsInMonth, monthlyCost } from '../core/engine';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { repeatLabel } from '../ui/dialogs';
import { Badge, Button, Card, Empty, IconButton, Stat } from '../ui/kit';
import { DueRow } from '../ui/rows';

export function Subscriptions() {
  const { data } = useStore();
  useSettings();
  const ui = useUI();
  const t = today();
  const subs = data.series.filter(s => s.kind === 'sub').sort((a, b) => a.status.localeCompare(b.status) || a.title.localeCompare(b.title));
  const active = subs.filter(s => s.status === 'active');
  const monthly = active.reduce((n, s) => n + monthlyCost(s.amount, s.rec), 0);
  const inMonth = itemsInMonth(data, ui.month).filter(i => i.kind === 'sub').sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = itemsBetween(data, t, `${Number(t.slice(0, 4)) + 2}${t.slice(4)}`).filter(i => i.kind === 'sub' && i.status === 'pending');

  return <div className="flex flex-col gap-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <Stat label="Monthly cost" value={money(Math.round(monthly))} hint="Active, averaged" />
      <Stat label="Annual cost" value={money(Math.round(monthly * 12))} hint="Active" />
      <Stat label="Active" value={active.length} hint={`${subs.length - active.length} paused or cancelled`} />
    </div>
    <Card title="Your subscriptions" action={<Button variant="primary" onClick={() => ui.open({ kind: 'series', type: 'sub' })}><LuPlus />New</Button>}>
      {subs.length ? <ul>{subs.map(s => {
        const next = upcoming.filter(i => i.seriesId === s.id).map(i => i.date).sort()[0];
        return <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-3 last:border-0" data-testid="sub-row">
          <div className="min-w-40 flex-1"><div className="truncate text-sm">{s.title}{s.provider && <span className="text-muted"> · {s.provider}</span>}</div>
            <div className="text-xs text-muted">{repeatLabel(s.rec)}{s.method && ` · ${s.method}`}{s.status === 'active' && next && ` · next ${fmtDate(next)}`}</div></div>
          <span className="text-sm tabular-nums">{money(s.amount)}</span>
          <select aria-label={`Status of ${s.title}`} value={s.status} onChange={(e: any) => A.setSeriesStatus(s.id, e.target.value)} className="min-h-9 rounded-lg border border-line bg-bg px-2 text-xs">
            <option value="active">Active</option><option value="paused">Paused</option><option value="cancelled">Cancelled</option></select>
          <IconButton label={`Edit ${s.title}`} onClick={() => ui.open({ kind: 'series', type: 'sub', id: s.id })}><LuPencil /></IconButton>
        </li>;
      })}</ul> : <Empty>Add streaming, software, gym, cloud storage or any other recurring plan.</Empty>}
    </Card>
    <Card title={`Payments in ${fmtMonth(ui.month)}`} action={inMonth.length ? <Badge>{money(inMonth.filter(i => i.status !== 'skipped').reduce((n, i) => n + (i.paidAmount ?? i.amount), 0))}</Badge> : null}>
      {inMonth.length ? <ul>{inMonth.map(i => <DueRow key={i.id} item={i} />)}</ul> : <Empty>No subscription payments in this month.</Empty>}
    </Card>
  </div>;
}
