import { LuPencil, LuPlus } from 'react-icons/lu';
import * as A from '../core/actions';
import { diffDays, fmtDate, fmtMonth, relDate, today } from '../core/dates';
import { itemsBetween, itemsInMonth, monthlyCost } from '../core/engine';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { repeatLabel } from '../ui/dialogs';
import { Badge, Button, Card, cx, Empty, IconButton, Stat } from '../ui/kit';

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
      {subs.length ? <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{subs.map(s => {
        const next = upcoming.filter(i => i.seriesId === s.id).map(i => i.date).sort()[0];
        return <article key={s.id} data-testid="sub-row" className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-bg/60 p-4 transition-colors hover:border-muted/60">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-fg">{s.title}</div>
              <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-wider text-muted">
                {[s.provider, repeatLabel(s.rec), s.method].filter(Boolean).join(' · ')}
              </div>
            </div>
            <IconButton label={`Edit ${s.title}`} className="!size-8" onClick={() => ui.open({ kind: 'series', type: 'sub', id: s.id })}><LuPencil size={14} /></IconButton>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-line pt-3">
            <span className="font-mono text-xl font-medium tabular-nums text-fg">{money(s.amount)}</span>
            <span className="font-mono text-[11px] text-muted">{s.status === 'active' && next ? `Next ${fmtDate(next)}` : s.status}</span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <Badge tone={s.status === 'active' ? 'good' : 'plain'}>{s.status}</Badge>
            <select aria-label={`Status of ${s.title}`} value={s.status} onChange={(e: any) => A.setSeriesStatus(s.id, e.target.value)}
              className="min-h-8 rounded-[2px] border border-line bg-surface px-2 font-mono text-[10px] uppercase tracking-wider text-fg">
              <option value="active">Active</option><option value="paused">Paused</option><option value="cancelled">Cancelled</option>
            </select>
          </div>
        </article>;
      })}</div> : <Empty>Add streaming, software, gym, cloud storage or any other recurring plan.</Empty>}
    </Card>
    <Card title={`Payments in ${fmtMonth(ui.month)}`} action={inMonth.length ? <Badge>{money(inMonth.filter(i => i.status !== 'skipped').reduce((n, i) => n + (i.paidAmount ?? i.amount), 0))}</Badge> : null}>
      {inMonth.length ? <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{inMonth.map(i => {
        const paid = i.status === 'done';
        const days = diffDays(t, i.date);
        const late = !paid && i.status === 'pending' && days < 0;
        return <article key={i.id} data-testid="due-row" className={cx(
          'flex min-w-0 flex-col justify-between rounded-[2px] border p-4 transition-colors',
          late ? 'border-bad/50 bg-surface' : 'border-line bg-bg/60 hover:border-muted/60',
        )}>
          <div className="flex items-start justify-between gap-2">
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ui.open({ kind: 'item', id: i.id, item: i })}>
              <div className="truncate text-sm font-medium text-fg">{i.title}</div>
              <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-wider text-muted">{i.provider || 'Subscription'}</div>
            </button>
            <Badge tone={paid ? 'good' : late ? 'bad' : i.status === 'skipped' ? 'plain' : 'warn'}>
              {paid ? 'Paid' : late ? 'Overdue' : i.status === 'skipped' ? 'Skipped' : 'Due'}
            </Badge>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-line pt-3">
            <span className="font-mono text-xl font-medium tabular-nums text-fg">{money(paid ? i.paidAmount ?? i.amount : i.amount)}</span>
            <span className={cx('font-mono text-[11px]', late ? 'text-bad' : 'text-muted')}>
              {paid ? `Paid ${relDate(i.paidOn || i.date)}` : i.status === 'skipped' ? `Skipped · ${relDate(i.date)}` : relDate(i.date)}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-end gap-2">
            {paid ? <Button variant="quiet" className="!min-h-8 !text-[10px]" onClick={() => A.setItemStatus(i, 'pending')}>Undo</Button>
              : i.status === 'pending' && <Button variant="primary" className="!min-h-8 !text-[10px]" onClick={() => ui.open({ kind: 'pay', item: i })}>Mark paid</Button>}
          </div>
        </article>;
      })}</div> : <Empty>No subscription payments in this month.</Empty>}
    </Card>
  </div>;
}
