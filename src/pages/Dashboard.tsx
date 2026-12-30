import { useEffect, useState } from 'react';
import { LuBell, LuPencil, LuPlus } from 'react-icons/lu';
import { addDays, fmtMonth, monthEnd, monthOf, monthStart, shiftMonth, today } from '../core/dates';
import { itemsBetween, itemsInMonth, monthStats } from '../core/engine';
import { evaluateAllVehicles } from '../core/maintenance';
import { dueAlerts } from '../core/platform';
import { initials, money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { ArrowPill, Badge, Bar, Button, Card, Empty, IconButton, MiniBarChart, Ring, Stat } from '../ui/kit';
import { DueRow, ReminderRow, reminderState, TaskRow } from '../ui/rows';

export function Dashboard() {
  const { data } = useStore();
  const settings = useSettings();
  const ui = useUI();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const h = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(h);
  }, []);
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateStr = now.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  const t = today();
  const current = ui.month === monthOf(t);
  const s = monthStats(data, ui.month);
  const items = itemsInMonth(data, ui.month);
  const tasks = items.filter(i => i.kind === 'task').sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.date.localeCompare(b.date));
  const todays = tasks.filter(i => i.date === t);
  const overdue = data.items.filter(i => i.kind === 'task' && i.status === 'pending' && i.date < t).sort((a, b) => b.date.localeCompare(a.date));
  const dues = (current ? [...data.items.filter(i => i.status === 'pending' && i.date < t), ...itemsBetween(data, t, addDays(t, 30)).filter(i => i.status === 'pending')]
    : itemsBetween(data, monthStart(ui.month), monthEnd(ui.month)).filter(i => i.status !== 'skipped')).filter(i => i.kind !== 'task').sort((a, b) => a.date.localeCompare(b.date));
  const bills = dues.filter(i => i.kind === 'bill');
  const subs = dues.filter(i => i.kind === 'sub');
  const allMonthBills = items.filter(i => i.kind === 'bill');
  const paidBills = allMonthBills.filter(i => i.status === 'done');
  const paidBillsSum = paidBills.reduce((a, b) => a + (b.paidAmount ?? b.amount), 0);
  const totalBillsSum = allMonthBills.reduce((a, b) => a + b.amount, 0);

  const reminders = data.reminders.filter(r => r.status === 'open' && (current || monthOf(r.dueDate) === ui.month))
    .sort((a, b) => reminderState(a, data).rank - reminderState(b, data).rank);
  const vehEvals = evaluateAllVehicles(data, settings.maintThresholds);
  const alerts = dueAlerts(data);

  const add = (label: string, dialog: any) => <Button onClick={() => ui.open(dialog)}><LuPlus size={13} />{label}</Button>;
  const list = current ? todays : tasks;
  const todaysDone = todays.filter(i => i.status === 'done').length;

  // 5-month cashflow bars for the bento chart
  const monthBars = [-3, -2, -1, 0, 1].map(offset => {
    const m = shiftMonth(ui.month, offset);
    const ms = monthStats(data, m);
    const val = Math.max(ms.income, ms.expenses);
    const lbl = fmtMonth(m).slice(0, 3).toUpperCase();
    return { label: lbl, value: val, active: offset === 0, sub: offset === 0 ? money(ms.income - ms.expenses) : money(val) };
  });

  const subsMonthlyTotal = subs.reduce((a, b) => a + b.amount, 0);
  const subsPaid = items.filter(i => i.kind === 'sub' && i.status === 'done').reduce((a, b) => a + (b.paidAmount ?? b.amount), 0);
  const subsAll = items.filter(i => i.kind === 'sub').reduce((a, b) => a + b.amount, 0);

  return <div className="flex flex-col gap-2.5">
    {/* Profile Greeting & Live Clock Banner */}
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-line bg-surface px-4 py-3.5 sm:px-5">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full border border-accent/60 bg-accent/20 font-mono text-xs font-semibold uppercase text-fg">{initials(settings.profileName)}</span>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Profile · {settings.profileName || 'Samdaniel'}</span>
            <IconButton label="Edit profile" className="!size-6" onClick={() => ui.open({ kind: 'profile' })}><LuPencil size={12} /></IconButton>
          </div>
          <div className="font-mono text-base font-medium uppercase tracking-[0.08em] text-fg sm:text-lg">Hi {settings.profileName || 'Samdaniel'}</div>
        </div>
      </div>
      <div className="text-right">
        <div className="font-mono text-lg font-medium tracking-tight tabular-nums text-fg sm:text-xl">{timeStr}</div>
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{dateStr}</div>
      </div>
    </div>

    {/* Row 1: Bento KPI & Cashflow Grid */}
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
      <div className="flex flex-col md:col-span-3">
        <Stat
          variant="accent"
          label={current ? "Today's focus" : 'Month tasks'}
          value={current ? todaysDone : s.done}
          denom={current ? `${todays.length} DUE` : `${s.total} TOTAL`}
          hint={current ? (overdue.length ? `${overdue.length} overdue` : 'On track') : fmtMonth(ui.month)}
        />
      </div>

      <div className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-surface p-4 sm:p-5 md:col-span-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Paid bills</span>
          <span className="font-mono text-xs text-muted/50">⋮</span>
        </div>
        <div className="my-6 flex items-baseline justify-between gap-2">
          <span className="font-mono text-4xl font-medium tracking-tight tabular-nums text-fg">{paidBills.length}</span>
          <span className="font-mono text-xs tabular-nums text-muted">/ {allMonthBills.length}</span>
        </div>
        <div className="flex items-center justify-between border-t border-line pt-3 font-mono text-[11px]">
          <span className="uppercase tracking-[0.12em] text-muted">Total</span>
          <span className="tabular-nums text-fg">{money(paidBillsSum)} / {money(totalBillsSum)}</span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-surface p-4 sm:p-5 md:col-span-6">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            {current ? 'Monthly balance' : `Balance · ${fmtMonth(ui.month)}`}
          </span>
          <ArrowPill label="Open finance" onClick={() => ui.go('money')} />
        </div>
        <div className="mt-4 grid items-end gap-4 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <div className="truncate font-mono text-3xl font-medium tracking-tight tabular-nums text-fg">
              {money(s.income - s.expenses)}
            </div>
            <div className="mt-2 flex gap-4 font-mono text-[11px] text-muted">
              <span>IN {money(s.income)}</span>
              <span>OUT {money(s.expenses)}</span>
            </div>
          </div>
          <div className="sm:col-span-7">
            <MiniBarChart bars={monthBars} />
          </div>
        </div>
      </div>
    </div>

    {/* Row 2: Today's Checklist + Accent Insight Card + Completion Ring & Stone Banner */}
    <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
      <Card
        title={current ? "Today's focus · All tasks" : `Tasks · ${fmtMonth(ui.month)}`}
        className="lg:col-span-5"
        action={<div className="flex items-center gap-2">
          <Button variant="primary" className="!min-h-7 !px-2.5 !text-[10px]" onClick={() => ui.open({ kind: 'add' })}><LuPlus size={12} />Quick add</Button>
          <ArrowPill label="Open tasks" onClick={() => ui.go('tasks')} />
        </div>}
      >
        {list.length ? <ul>{list.map(i => <TaskRow key={i.id} item={i} data={data} showDate={!current} />)}</ul>
          : <Empty action={<Button onClick={() => ui.go('tasks')}>Choose from activities</Button>}>{current ? 'Nothing planned for today.' : 'No tasks recorded in this month.'}</Empty>}
      </Card>

      <section className="relative flex min-h-60 flex-col justify-between overflow-hidden rounded-[2px] border border-accent bg-accent p-5 text-ink lg:col-span-3">
        <svg viewBox="0 0 120 120" className="pointer-events-none absolute -right-4 -top-4 size-36 text-ink/25" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
          <circle cx="70" cy="40" r="52" />
          <polygon points="70,0 118,86 22,86" />
          <line x1="70" y1="0" x2="70" y2="86" />
        </svg>
        <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/75">Daymark Focus</div>
        <div className="my-auto py-4">
          <h2 className="font-mono text-xl font-medium uppercase leading-snug tracking-wide text-ink">
            {overdue.length > 0 ? `${overdue.length} Overdue Item${overdue.length > 1 ? 's' : ''}` :
              bills.length > 0 ? `${bills.length} Bill${bills.length > 1 ? 's' : ''} Upcoming` :
                'All Clear For Today'}
          </h2>
          <p className="mt-2 font-mono text-[11px] uppercase leading-relaxed tracking-wider text-ink/80">
            {overdue.length > 0 ? 'Review overdue tasks to keep your monthly completion on track.' :
              bills.length > 0 ? `Next due: ${bills[0].title} (${money(bills[0].amount)}).` :
                'Private, offline personal manager. All data stays in this browser.'}
          </p>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5">
            <span className="size-1.5 rounded-full bg-ink" />
            <span className="size-1.5 rounded-full border border-ink/60" />
            <span className="size-1.5 rounded-full border border-ink/60" />
          </div>
          <button type="button" onClick={() => ui.go(overdue.length > 0 ? 'tasks' : bills.length > 0 ? 'money' : 'calendar')}
            className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink underline-offset-4 hover:underline">
            Open →
          </button>
        </div>
      </section>

      <div className="flex flex-col gap-2.5 lg:col-span-4">
        <div className="grid flex-1 grid-cols-2 gap-2.5">
          <div className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-surface p-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Subscriptions</span>
            <div className="my-4">
              <div className="flex items-baseline justify-between gap-1">
                <span className="truncate font-mono text-2xl font-medium tabular-nums text-fg">{money(subsPaid)}</span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">/ {money(subsAll || subsMonthlyTotal)}</span>
              </div>
              <div className="mt-3"><Bar value={subsPaid} max={subsAll || subsMonthlyTotal || 1} /></div>
            </div>
            <button type="button" onClick={() => ui.go('subs')} className="text-left font-mono text-[10px] uppercase tracking-[0.12em] text-muted hover:text-fg">
              Manage →
            </button>
          </div>

          <div className="flex min-w-0 flex-col items-center justify-center rounded-[2px] border border-line bg-surface p-4">
            <Ring
              value={s.done}
              max={s.due || 1}
              center={s.rate === null ? '–' : `${s.rate}%`}
              label="Completion"
              testId="completion"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-[2px] border border-stone bg-stone p-4 text-stone-ink sm:p-5">
          <div className="min-w-0">
            <div className="font-mono text-sm font-medium uppercase leading-tight tracking-[0.06em]">Monthly Archive</div>
            <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.1em] text-stone-ink/75">
              {s.total} Records · Export .XLSX
            </div>
          </div>
          <ArrowPill label="Open monthly archive" variant="dark" onClick={() => ui.go('archive')} />
        </div>
      </div>
    </div>

    {/* Row 3: All Reminders, Overdue, Bills, Subscriptions, Vehicles */}
    <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
      <div className="flex min-w-0 flex-col gap-2.5 lg:col-span-6">
        <Card title={`All reminders (${alerts.length})`}>
          {alerts.length ? <ul>{alerts.map(a => <li key={a.key} className="border-b border-line last:border-0">
            <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-raised/40" onClick={() => ui.go(a.route)}>
              <LuBell size={14} className="shrink-0 text-accent-strong" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{a.title}</div>
                <div className="font-mono text-[11px] text-muted">{a.detail}</div>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted">Open →</span>
            </button>
          </li>)}</ul>
            : <Empty>No reminders due right now. Tasks with “Remind me”, bills, renewals, vehicle services, PUC &amp; debt dues appear here.</Empty>}
        </Card>
        {current && overdue.length > 0 && <Card title={`Overdue (${overdue.length})`}>
          <ul>{overdue.slice(0, 5).map(i => <TaskRow key={i.id} item={i} data={data} />)}</ul>
          {overdue.length > 5 && <p className="pt-2 font-mono text-[11px] text-muted">Showing 5 of {overdue.length}.</p>}
        </Card>}
        <Card title={current ? 'Upcoming bills' : 'Bills'} action={<ArrowPill label="Open finance" onClick={() => ui.go('money')} />}>
          {bills.length ? <ul>{bills.slice(0, 5).map(i => <DueRow key={i.id} item={i} />)}</ul> : <Empty action={add('Add bill', { kind: 'series', type: 'bill' })}>No bills due.</Empty>}
        </Card>
      </div>
      <div className="flex min-w-0 flex-col gap-2.5 lg:col-span-6">
        <Card title={current ? 'Subscription renewals' : 'Subscriptions'} action={<ArrowPill label="Open subscriptions" onClick={() => ui.go('subs')} />}>
          {subs.length ? <ul>{subs.slice(0, 5).map(i => <DueRow key={i.id} item={i} />)}</ul> : <Empty action={add('Add subscription', { kind: 'series', type: 'sub' })}>No renewals {current ? 'in the next 30 days' : 'this month'}.</Empty>}
        </Card>
        <Card title="Vehicle maintenance" action={<ArrowPill label="Open vehicles" onClick={() => ui.go('vehicles')} />}>
          {vehEvals.length ? (
            <ul className="divide-y divide-line">
              {vehEvals.map(ev => (
                <li key={ev.vehicle.id} className="py-2.5 first:pt-0 last:pb-0">
                  <button type="button" className="w-full text-left" onClick={() => ui.go('vehicles')}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-fg">{ev.vehicle.name}</span>
                      <Badge tone={ev.overallStatus === 'Overdue' ? 'bad' : ev.overallStatus === 'Good' ? 'good' : 'warn'}>{ev.overallStatus}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted">
                      <span>{ev.currentOdometer.toLocaleString('en-IN')} km</span>
                      <span>
                        {ev.needsVariantConfirmation || ev.schedulePendingVerification
                          ? 'Confirm variant'
                          : ev.nextService
                            ? `${ev.nextService.label}${ev.nextService.remainingKm !== null ? ` · ${ev.nextService.remainingKm < 0 ? `${Math.abs(ev.nextService.remainingKm).toLocaleString('en-IN')} km overdue` : `${ev.nextService.remainingKm.toLocaleString('en-IN')} km left`}` : ''}`
                            : 'Up to date'}
                      </span>
                    </div>
                    {ev.dashboardUpcoming.length > 0 && (
                      <div className="mt-1 truncate font-mono text-[10px] text-muted/90">
                        Next: {ev.dashboardUpcoming.slice(0, 2).map(x => `${x.componentName} (${x.actionLabel})`).join(' · ')}
                      </div>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : reminders.length ? <ul>{reminders.map(r => <ReminderRow key={r.id} r={r} data={data} />)}</ul>
            : <Empty action={add('Add vehicle', { kind: 'vehicle' })}>Nothing scheduled.</Empty>}
        </Card>
      </div>
    </div>
  </div>;
}
