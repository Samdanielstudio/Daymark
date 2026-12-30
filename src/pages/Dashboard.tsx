import { useEffect, useState } from 'react';
import { LuBell, LuPencil, LuPlus, LuTriangleAlert } from 'react-icons/lu';
import { addDays, diffDays, fmtDate, fmtMonth, monthEnd, monthOf, monthStart, shiftMonth, today } from '../core/dates';
import { itemsBetween, itemsInMonth, monthStats } from '../core/engine';
import { evaluateAllVehicles } from '../core/maintenance';
import { dueAlerts } from '../core/platform';
import { initials, money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { ArrowPill, Badge, Bar, Button, Card, Empty, IconButton, MiniBarChart } from '../ui/kit';
import { DueRow, TaskRow } from '../ui/rows';

const QUOTES = [
  'Small consistent actions beat occasional bursts of effort.',
  'Finish what matters most before the day gets noisy.',
  'Clarity comes from doing, not overthinking.',
  'One completed task builds momentum for the next.',
  'Take care of today and tomorrow becomes lighter.',
  'Progress is quiet, steady, and cumulative.',
  'Keep your promises to yourself in the small things.',
  'A calm plan outperforms a frantic rush.',
  'Focus on what you can move forward right now.',
  'Order in your space creates order in your mind.',
  'Do the next right thing, simply and well.',
  'Consistency is the real shortcut to peace of mind.',
  'Protect your attention like your most valuable asset.',
  'Start with the task you have been postponing.',
  'Good systems make good days repeatable.',
  'Done is far better than endlessly planned.',
  'Rest is earned by honest, focused work.',
  'Tidy surroundings invite clear thinking.',
  'Every routine you honour frees mental energy.',
  'Move steadily; speed follows direction.',
  'Keep today simple enough to finish well.',
  'Respect your time by deciding what comes first.',
  'A little preparation prevents a lot of stress.',
  'Show up for your goals even on ordinary days.',
  'Discipline today creates freedom tomorrow.',
  'Reduce friction, follow the plan, enjoy the evening.',
  'You do not need a perfect day to make real progress.',
  'Maintenance today prevents emergencies later.',
  'Momentum begins with a single checkbox.',
  'Stay patient, stay steady, keep building.',
  'End the day proud of how you used your hours.',
];

function dailyQuote(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dayNum = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return QUOTES[Math.abs(dayNum) % QUOTES.length];
}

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
  const longDateStr = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const t = today();
  const current = ui.month === monthOf(t);
  const s = monthStats(data, ui.month);
  const items = itemsInMonth(data, ui.month);
  const tasks = items.filter(i => i.kind === 'task').sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.date.localeCompare(b.date));
  const todays = tasks.filter(i => i.date === t);
  const overdue = data.items.filter(i => i.kind === 'task' && i.status === 'pending' && i.date < t).sort((a, b) => b.date.localeCompare(a.date));
  const dues = (current ? [...data.items.filter(i => i.status === 'pending' && i.date < t), ...itemsBetween(data, t, addDays(t, 30)).filter(i => i.status === 'pending')]
    : itemsBetween(data, monthStart(ui.month), monthEnd(ui.month)).filter(i => i.status !== 'skipped')).filter(i => i.kind !== 'task').sort((a, b) => a.date.localeCompare(b.date));
  const subs = dues.filter(i => i.kind === 'sub');

  // Strict 7-day reminder window (today + next 6 days) — never deletes long-term reminders
  const weekCutoff = addDays(t, 6);
  const alerts = dueAlerts(data).filter(a => a.date <= weekCutoff);

  // Important / non-routine vehicle maintenance alerts (conditional visibility)
  const vehEvals = evaluateAllVehicles(data, settings.maintThresholds);
  const importantVehAlerts: { key: string; vehicle: string; task: string; detail: string; urgency: 'overdue' | 'due' | 'upcoming' }[] = [];
  for (const ev of vehEvals) {
    if (ev.nextService && ev.nextService.urgency !== 'good') {
      const urg = ev.nextService.urgency === 'overdue' ? 'overdue' : (ev.nextService.urgency === 'due' || ev.nextService.urgency === 'due-soon') ? 'due' : 'upcoming';
      importantVehAlerts.push({
        key: `svc-${ev.vehicle.id}-${ev.nextService.milestoneId}`,
        vehicle: ev.vehicle.name,
        task: ev.nextService.label,
        detail: [
          ev.nextService.dueKm ? `${ev.nextService.dueKm.toLocaleString('en-IN')} km` : '',
          ev.nextService.dueDate ? fmtDate(ev.nextService.dueDate) : '',
        ].filter(Boolean).join(' · '),
        urgency: urg,
      });
    }
    for (const c of ev.alerts) {
      if (c.isRoutineReminder) continue;
      if (!c.isReplacement && c.priority !== 'high' && c.urgency !== 'overdue') continue;
      const urg = c.urgency === 'overdue' ? 'overdue' : (c.urgency === 'due' || c.urgency === 'due-soon') ? 'due' : 'upcoming';
      importantVehAlerts.push({
        key: c.alertKey,
        vehicle: ev.vehicle.name,
        task: `${c.componentName} (${c.actionLabel})`,
        detail: c.summaryText,
        urgency: urg,
      });
    }
  }
  importantVehAlerts.sort((a, b) => ({ overdue: 0, due: 1, upcoming: 2 }[a.urgency] - { overdue: 0, due: 1, upcoming: 2 }[b.urgency]));

  const add = (label: string, dialog: any) => <Button onClick={() => ui.open(dialog)}><LuPlus size={13} />{label}</Button>;
  const list = current ? todays : tasks;
  const todaysDone = todays.filter(i => i.status === 'done').length;
  const todaysLeft = todays.length - todaysDone;
  const todaysPct = todays.length ? Math.round((todaysDone / todays.length) * 100) : 0;

  // 5-month cashflow bars for the bento chart
  const monthBars = [-3, -2, -1, 0, 1].map(offset => {
    const m = shiftMonth(ui.month, offset);
    const ms = monthStats(data, m);
    const val = Math.max(ms.income, ms.expenses);
    const lbl = fmtMonth(m).slice(0, 3).toUpperCase();
    return { label: lbl, value: val, active: offset === 0, sub: offset === 0 ? money(ms.income - ms.expenses) : money(val) };
  });

  return <div className="flex flex-col gap-3">
    {/* 1. Profile Greeting & Live Clock Banner (unchanged) */}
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

    {/* 2. Daily Greeting, Date & Changing Motivational Quote */}
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-[2px] border border-line bg-surface/70 px-4 py-3 sm:px-5">
      <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent-strong">{longDateStr}</span>
      <p className="text-xs italic text-fg/85 sm:text-sm">&ldquo;{dailyQuote(t)}&rdquo;</p>
    </div>

    {/* 3. Important Vehicle Maintenance Alerts (conditional visibility) */}
    {importantVehAlerts.length > 0 && (
      <section className="rounded-[2px] border border-warn/50 bg-surface p-4 sm:p-5">
        <header className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LuTriangleAlert size={15} className="text-warn" />
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-warn">
              Important Vehicle Maintenance ({importantVehAlerts.length})
            </h2>
          </div>
          <Button variant="quiet" className="!min-h-7 !px-2.5 !text-[10px]" onClick={() => ui.go('vehicles')}>View details</Button>
        </header>
        <ul className="divide-y divide-line">
          {importantVehAlerts.slice(0, 5).map(a => (
            <li key={a.key} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-fg">{a.vehicle}</span>
                  <span className="text-sm text-fg/80">· {a.task}</span>
                </div>
                <div className="font-mono text-[11px] text-muted">{a.detail}</div>
              </div>
              <Badge tone={a.urgency === 'overdue' ? 'bad' : a.urgency === 'due' ? 'warn' : 'plain'}>
                {a.urgency === 'overdue' ? 'Overdue' : a.urgency === 'due' ? 'Due' : 'Upcoming'}
              </Badge>
            </li>
          ))}
        </ul>
      </section>
    )}

    {/* 4. All Tasks for Today (largest, most prominent section) */}
    <Card
      title={current ? 'All Tasks for Today' : `Tasks · ${fmtMonth(ui.month)}`}
      action={<div className="flex items-center gap-2">
        <Button variant="primary" className="!min-h-8 !px-3 !text-[10px]" onClick={() => ui.open({ kind: 'add' })}><LuPlus size={12} />Add task</Button>
        <ArrowPill label="Open tasks" onClick={() => ui.go('tasks')} />
      </div>}
    >
      <div className="mb-4 rounded-[2px] border border-line bg-bg/60 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-fg"><strong>{current ? todays.length : s.total}</strong> total</span>
            <span className="text-accent-strong"><strong>{current ? todaysDone : s.done}</strong> done</span>
            <span className="text-muted"><strong>{current ? todaysLeft : s.pending}</strong> left</span>
            {current && overdue.length > 0 && <span className="text-bad"><strong>{overdue.length}</strong> overdue</span>}
          </div>
          <span className="font-medium text-fg">{current ? todaysPct : (s.rate ?? 0)}%</span>
        </div>
        <div className="mt-2"><Bar value={current ? todaysDone : s.done} max={(current ? todays.length : s.due) || 1} /></div>
      </div>

      {list.length ? <ul>{list.map(i => <TaskRow key={i.id} item={i} data={data} showDate={!current} />)}</ul>
        : <Empty action={<Button onClick={() => ui.go('tasks')}>Open tasks</Button>}>{current ? 'No tasks scheduled for today.' : 'No tasks recorded in this month.'}</Empty>}

      {current && overdue.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-bad">Overdue ({overdue.length})</div>
          <ul>{overdue.slice(0, 5).map(i => <TaskRow key={i.id} item={i} data={data} />)}</ul>
        </div>
      )}
    </Card>

    {/* 5. Monthly Balance */}
    <div className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-surface p-4 sm:p-5">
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

    {/* 6. Reminders (Next 7 Days Only) & 7. Subscriptions */}
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <Card title={`Reminders · Next 7 days (${alerts.length})`}>
        {alerts.length ? <ul>{alerts.map(a => {
          const d = diffDays(t, a.date);
          const rel = d < 0 ? `${-d}d overdue` : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`;
          return <li key={a.key} className="border-b border-line last:border-0">
            <button type="button" className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-raised/40" onClick={() => ui.go(a.route)}>
              <LuBell size={14} className="shrink-0 text-accent-strong" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{a.title}</div>
                <div className="font-mono text-[11px] text-muted">{fmtDate(a.date)} · {rel}</div>
              </div>
              <Badge tone={d < 0 ? 'bad' : d === 0 ? 'warn' : 'plain'}>{rel}</Badge>
            </button>
          </li>;
        })}</ul>
          : <Empty>No reminders in the next 7 days.</Empty>}
      </Card>

      <Card title={current ? 'Subscriptions' : `Subscriptions · ${fmtMonth(ui.month)}`} action={<ArrowPill label="Open subscriptions" onClick={() => ui.go('subs')} />}>
        {subs.length ? <ul>{subs.slice(0, 5).map(i => <DueRow key={i.id} item={i} />)}</ul>
          : <Empty action={add('Add subscription', { kind: 'series', type: 'sub' })}>No renewals {current ? 'in the next 30 days' : 'this month'}.</Empty>}
      </Card>
    </div>

    {/* 8. Monthly Archive */}
    <div className="flex items-center justify-between gap-4 rounded-[2px] border border-stone bg-stone p-4 text-stone-ink sm:p-5">
      <div className="min-w-0">
        <div className="font-mono text-sm font-medium uppercase leading-tight tracking-[0.06em]">Monthly Archive</div>
        <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.1em] text-stone-ink/75">
          {s.total} Records · Export .XLSX
        </div>
      </div>
      <ArrowPill label="Open monthly archive" variant="dark" onClick={() => ui.go('archive')} />
    </div>
  </div>;
}
