import { useEffect, useState } from 'react';
import {
  LuArrowDown, LuArrowUp, LuBell, LuCheck, LuEyeOff, LuGripVertical, LuLayoutGrid,
  LuPencil, LuPlus, LuSettings2, LuTrash2, LuTriangleAlert,
} from 'react-icons/lu';
import { addDays, diffDays, fmtDate, fmtMonth, monthEnd, monthOf, monthStart, shiftMonth, today } from '../core/dates';
import { itemsBetween, itemsInMonth, monthlyCost, monthStats } from '../core/engine';
import { evaluateAllVehicles } from '../core/maintenance';
import { dueAlerts } from '../core/platform';
import { useProfiles } from '../core/profiles';
import { initials, money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import {
  createWidgetInstance,
  DEFAULT_DASHBOARD_WIDGETS,
  getWidgetMeta,
  loadDashboardWidgets,
  saveDashboardWidgets,
  SIZE_SPAN,
  type WidgetInstance,
  type WidgetSize,
  type WidgetType,
} from '../core/widgets';
import { useUI } from '../ui/context';
import { catName } from '../ui/dialogs';
import { ArrowPill, Badge, Bar, Button, Card, cx, Empty, IconButton, MiniBarChart, Ring, Stat } from '../ui/kit';
import { DueRow, TaskRow } from '../ui/rows';
import { WidgetLibraryModal, WidgetSettingsModal } from '../ui/widgetLibrary';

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
  const { active: activeProfile } = useProfiles();
  const ui = useUI();
  const [now, setNow] = useState(() => new Date());
  const widgets: WidgetInstance[] = loadDashboardWidgets();
  const [editMode, setEditMode] = useState(false);
  const [showLib, setShowLib] = useState(false);
  const [settingsId, setSettingsId] = useState('');
  const [dragId, setDragId] = useState('');
  const [overId, setOverId] = useState('');

  useEffect(() => {
    const h = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(h);
  }, []);

  const persistWidgets = (next: WidgetInstance[]) => {
    saveDashboardWidgets(next);
  };
  const addWidget = (type: WidgetType) => {
    persistWidgets([...widgets, createWidgetInstance(type)]);
    ui.toast(`Added ${getWidgetMeta(type)?.name ?? 'widget'}`);
  };
  const toggleHide = (id: string) => {
    persistWidgets(widgets.map(w => w.id === id ? { ...w, hidden: !w.hidden } : w));
  };
  const removeWidget = (id: string) => {
    persistWidgets(widgets.filter(w => w.id !== id));
    ui.toast('Widget removed (data preserved)');
  };
  const patchWidget = (id: string, patch: Partial<WidgetInstance>) => {
    persistWidgets(widgets.map(w => w.id === id ? { ...w, ...patch } : w));
  };
  const moveWidget = (fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    const fromIdx = widgets.findIndex(w => w.id === fromId);
    const toIdx = widgets.findIndex(w => w.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...widgets];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    persistWidgets(next);
  };
  const stepWidget = (id: string, dir: -1 | 1) => {
    const visible = widgets.filter(w => !w.hidden);
    const vi = visible.findIndex(w => w.id === id);
    const target = visible[vi + dir];
    if (target) moveWidget(id, target.id);
  };
  const resetLayout = () => {
    persistWidgets(DEFAULT_DASHBOARD_WIDGETS.map(w => ({ ...w })));
    ui.toast('Dashboard layout reset');
  };

  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const dateStr = now.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  const t = today();
  const current = ui.month === monthOf(t);
  const s = monthStats(data, ui.month);
  const items = itemsInMonth(data, ui.month);
  const tasks = items.filter(i => i.kind === 'task').sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.date.localeCompare(b.date));
  const todays = tasks.filter(i => i.date === t);
  const somedayTasks = data.items.filter(i => i.kind === 'task' && i.status === 'pending' && i.date === '9999-12-31');
  const overdue = data.items.filter(i => i.kind === 'task' && i.status === 'pending' && i.date < t).sort((a, b) => b.date.localeCompare(a.date));
  const upcoming7 = itemsBetween(data, addDays(t, 1), addDays(t, 7)).filter(i => i.kind === 'task' && i.status === 'pending').sort((a, b) => a.date.localeCompare(b.date));
  const doneRecent = data.items.filter(i => i.kind === 'task' && i.status === 'done').sort((a, b) => (b.doneAt || b.date).localeCompare(a.doneAt || a.date));
  const dues = (current ? [...data.items.filter(i => i.status === 'pending' && i.date < t), ...itemsBetween(data, t, addDays(t, 30)).filter(i => i.status === 'pending')]
    : itemsBetween(data, monthStart(ui.month), monthEnd(ui.month)).filter(i => i.status !== 'skipped')).filter(i => i.kind !== 'task').sort((a, b) => a.date.localeCompare(b.date));
  const bills = dues.filter(i => i.kind === 'bill');
  const subs = dues.filter(i => i.kind === 'sub');
  const activeSubs = data.series.filter(x => x.kind === 'sub' && x.status === 'active');
  const subMonthly = activeSubs.reduce((n, x) => n + monthlyCost(x.amount, x.rec), 0);

  const weekCutoff = addDays(t, 6);
  const allDueAlerts = dueAlerts(data);
  const alerts7d = allDueAlerts.filter(a => a.date <= weekCutoff);
  const alertsToday = allDueAlerts.filter(a => a.date <= t);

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
          ev.nextService.remainingKm !== null ? (ev.nextService.remainingKm < 0 ? `${Math.abs(ev.nextService.remainingKm).toLocaleString('en-IN')} km overdue` : `${ev.nextService.remainingKm.toLocaleString('en-IN')} km left`) : '',
          ev.nextService.dueDate ? fmtDate(ev.nextService.dueDate) : '',
        ].filter(Boolean).join(' · '),
        urgency: urg,
      });
    }
  }
  importantVehAlerts.sort((a, b) => ({ overdue: 0, due: 1, upcoming: 2 }[a.urgency] - { overdue: 0, due: 1, upcoming: 2 }[b.urgency]));

  const list = current ? todays : tasks;
  const todaysDone = todays.filter(i => i.status === 'done').length;
  const todaysLeft = todays.length - todaysDone;
  const todaysPct = todays.length ? Math.round((todaysDone / todays.length) * 100) : 0;

  const monthBars = [-3, -2, -1, 0, 1].map(offset => {
    const m = shiftMonth(ui.month, offset);
    const ms = monthStats(data, m);
    const val = Math.max(ms.income, ms.expenses);
    const lbl = fmtMonth(m).slice(0, 3).toUpperCase();
    return { label: lbl, value: val, active: offset === 0, sub: offset === 0 ? money(ms.income - ms.expenses) : money(val) };
  });

  const byCat = new Map<string, number>();
  data.tx.filter(x => x.type === 'expense' && monthOf(x.date) === ui.month).forEach(x => byCat.set(x.categoryId, (byCat.get(x.categoryId) || 0) + x.amount));
  const topCats = [...byCat].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const renderWidget = (w: WidgetInstance) => {
    const customTitle = w.title;
    switch (w.type) {
      case 'greeting':
        return <div className="rounded-[2px] border border-line bg-surface/70 px-4 py-3 text-center sm:px-5 sm:text-left">
          <p className="text-xs italic text-fg/85 sm:text-sm">&ldquo;{dailyQuote(t)}&rdquo;</p>
        </div>;

      case 'vehicle-alerts':
        if (!importantVehAlerts.length && !editMode) return null;
        return <section className="rounded-[2px] border border-warn/50 bg-surface p-4 sm:p-5">
          <header className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <LuTriangleAlert size={15} className="text-warn" />
              <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-warn">
                {customTitle || `Important Vehicle Maintenance (${importantVehAlerts.length})`}
              </h2>
            </div>
            <Button variant="quiet" className="!min-h-7 !px-2.5 !text-[10px]" onClick={() => ui.go('vehicles')}>View details</Button>
          </header>
          {importantVehAlerts.length ? <ul className="divide-y divide-line">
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
          </ul> : <p className="text-xs text-muted">No important vehicle maintenance alerts right now (auto-hidden outside edit mode).</p>}
        </section>;

      case 'all-tasks':
        return <Card
          title={customTitle || (current ? 'All Tasks for Today' : `Tasks · ${fmtMonth(ui.month)}`)}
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
          {current && somedayTasks.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Someday / No Date ({somedayTasks.length})</div>
              <ul>{somedayTasks.slice(0, 5).map(i => <TaskRow key={i.id} item={i} data={data} showDate={false} />)}</ul>
            </div>
          )}
        </Card>;

      case 'monthly-balance':
        return <div className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-surface p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              {customTitle || (current ? 'Monthly balance' : `Balance · ${fmtMonth(ui.month)}`)}
            </span>
            <ArrowPill label="Open finance" onClick={() => ui.go('money')} />
          </div>
          <div className="mt-4 grid items-end gap-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <div className="truncate font-mono text-3xl font-medium tracking-tight tabular-nums text-fg">{money(s.income - s.expenses)}</div>
              <div className="mt-2 flex gap-4 font-mono text-[11px] text-muted">
                <span>IN {money(s.income)}</span>
                <span>OUT {money(s.expenses)}</span>
              </div>
            </div>
            <div className="sm:col-span-7"><MiniBarChart bars={monthBars} /></div>
          </div>
        </div>;

      case 'reminders-7d':
      case 'reminders-today': {
        const listAlerts = w.type === 'reminders-today' ? alertsToday : alerts7d;
        const heading = customTitle || (w.type === 'reminders-today' ? `Today's reminders (${listAlerts.length})` : `Reminders · Next 7 days (${listAlerts.length})`);
        return <Card title={heading}>
          {listAlerts.length ? <ul>{listAlerts.map(a => {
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
          })}</ul> : <Empty>{w.type === 'reminders-today' ? 'No reminders due today.' : 'No reminders in the next 7 days.'}</Empty>}
        </Card>;
      }

      case 'subscriptions':
        return <Card title={customTitle || (current ? 'Subscriptions' : `Subscriptions · ${fmtMonth(ui.month)}`)} action={<ArrowPill label="Open subscriptions" onClick={() => ui.go('subs')} />}>
          {subs.length ? <ul>{subs.slice(0, 5).map(i => <DueRow key={i.id} item={i} />)}</ul>
            : <Empty action={<Button onClick={() => ui.open({ kind: 'series', type: 'sub' })}><LuPlus size={13} />Add subscription</Button>}>No renewals {current ? 'in the next 30 days' : 'this month'}.</Empty>}
        </Card>;

      case 'monthly-archive':
        return <div className="flex items-center justify-between gap-4 rounded-[2px] border border-stone bg-stone p-4 text-stone-ink sm:p-5">
          <div className="min-w-0">
            <div className="font-mono text-sm font-medium uppercase leading-tight tracking-[0.06em]">{customTitle || 'Monthly Archive'}</div>
            <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.1em] text-stone-ink/75">{s.total} Records · Export .XLSX</div>
          </div>
          <ArrowPill label="Open monthly archive" variant="dark" onClick={() => ui.go('archive')} />
        </div>;

      case 'completion-progress':
        return <Card title={customTitle || 'Daily Completion'} className="flex flex-col items-center justify-center">
          <Ring value={todaysDone} max={todays.length || 1} center={`${todaysPct}%`} label="Done" testId="completion" />
        </Card>;

      case 'overdue-tasks':
        return <Card title={customTitle || `Overdue Tasks (${overdue.length})`}>
          {overdue.length ? <ul>{overdue.slice(0, 6).map(i => <TaskRow key={i.id} item={i} data={data} />)}</ul>
            : <Empty>No overdue tasks.</Empty>}
        </Card>;

      case 'upcoming-7d':
        return <Card title={customTitle || `Upcoming · 7 days (${upcoming7.length})`}>
          {upcoming7.length ? <ul>{upcoming7.slice(0, 6).map(i => <TaskRow key={i.id} item={i} data={data} />)}</ul>
            : <Empty>Nothing upcoming in the next 7 days.</Empty>}
        </Card>;

      case 'recently-completed':
        return <Card title={customTitle || 'Recently Completed'}>
          {doneRecent.length ? <ul>{doneRecent.slice(0, 6).map(i => <TaskRow key={i.id} item={i} data={data} />)}</ul>
            : <Empty>No completed tasks yet.</Empty>}
        </Card>;

      case 'quick-add':
        return <Card title={customTitle || 'Quick Add'}>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" onClick={() => ui.open({ kind: 'series', type: 'task' })}><LuPlus size={12} />Task</Button>
            <Button onClick={() => ui.open({ kind: 'tx', type: 'expense' })}><LuPlus size={12} />Expense</Button>
            <Button onClick={() => ui.open({ kind: 'series', type: 'bill' })}><LuPlus size={12} />Bill</Button>
            <Button onClick={() => ui.open({ kind: 'odometer' })}><LuPlus size={12} />Odometer</Button>
          </div>
        </Card>;

      case 'vehicle-overview':
      case 'vehicle-service': {
        const filtered = w.config?.vehicleId ? vehEvals.filter(e => e.vehicle.id === w.config?.vehicleId) : vehEvals;
        return <Card title={customTitle || (w.type === 'vehicle-service' ? 'Upcoming Vehicle Service' : 'Vehicle Status')} action={<ArrowPill label="Open vehicles" onClick={() => ui.go('vehicles')} />}>
          {filtered.length ? <ul className="divide-y divide-line">{filtered.map(ev => (
            <li key={ev.vehicle.id} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-fg">{ev.vehicle.name}</span>
                <Badge tone={ev.overallStatus === 'Overdue' ? 'bad' : ev.overallStatus === 'Good' ? 'good' : 'warn'}>{ev.overallStatus}</Badge>
              </div>
              <div className="mt-1 font-mono text-[11px] text-muted">
                {ev.currentOdometer.toLocaleString('en-IN')} km{ev.nextService ? ` · ${ev.nextService.label}` : ''}
              </div>
              {ev.nextService && <div className="mt-2"><Bar value={ev.nextService.progress} max={1} /></div>}
            </li>
          ))}</ul> : <Empty>No vehicles added yet.</Empty>}
        </Card>;
      }

      case 'monthly-income':
        return <Stat label={customTitle || 'Monthly Income'} value={money(s.income)} tone="good" hint={fmtMonth(ui.month, true)} />;

      case 'monthly-expenses':
        return <Stat label={customTitle || 'Monthly Expenses'} value={money(s.expenses)} hint={fmtMonth(ui.month, true)} />;

      case 'upcoming-bills':
        return <Card title={customTitle || 'Upcoming Bills'} action={<ArrowPill label="Open finance" onClick={() => ui.go('money')} />}>
          {bills.length ? <ul>{bills.slice(0, 5).map(i => <DueRow key={i.id} item={i} />)}</ul>
            : <Empty>No bills due.</Empty>}
        </Card>;

      case 'spending-summary':
        return <Card title={customTitle || 'Spending Summary'} action={<ArrowPill label="Open finance" onClick={() => ui.go('money')} />}>
          {topCats.length ? <ul className="flex flex-col gap-2.5">{topCats.map(([id, val]) => (
            <li key={id}>
              <div className="mb-1 flex justify-between text-xs"><span className="truncate">{catName(data, id)}</span><span className="font-mono tabular-nums text-muted">{money(val)}</span></div>
              <Bar value={val} max={topCats[0][1]} />
            </li>
          ))}</ul> : <Empty>No expenses recorded this month.</Empty>}
        </Card>;

      case 'debt-summary': {
        const activeDebts = data.debts.filter(d => d.status === 'active');
        const total = activeDebts.reduce((n, d) => n + d.currentBalance, 0);
        return <Stat label={customTitle || 'Outstanding Debt'} value={money(total)} hint={`${activeDebts.length} active`} />;
      }

      case 'sub-monthly-cost':
        return <Stat label={customTitle || 'Subscription Cost'} value={money(Math.round(subMonthly))} hint={`${money(Math.round(subMonthly * 12))}/yr · ${activeSubs.length} active`} />;
    }
  };

  const visibleWidgets = widgets.filter(w => !w.hidden);
  const editingWidget = settingsId ? widgets.find(w => w.id === settingsId) : null;

  return <div className="flex flex-col gap-3">
    {/* Profile Greeting & Live Clock Banner (unchanged) */}
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-line bg-surface px-4 py-3.5 sm:px-5">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-accent/60 bg-accent/20 font-mono text-xs font-semibold uppercase text-fg" style={activeProfile.avatarData ? { background: activeProfile.color } : undefined}>
          {activeProfile.avatarData ? <img src={activeProfile.avatarData} alt={activeProfile.displayName} className="size-full object-cover" /> : initials(settings.profileName)}
        </span>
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

    {/* Compact Dashboard Customisation Bar */}
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button variant="quiet" className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setShowLib(true)}>
        <LuLayoutGrid size={13} />Widgets
      </Button>
      <Button variant={editMode ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setEditMode(e => !e)}>
        {editMode ? <><LuCheck size={13} />Done</> : <><LuSettings2 size={13} />Edit Dashboard</>}
      </Button>
    </div>

    {/* Customisable Drag-and-Drop Widget Grid */}
    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
      {visibleWidgets.map(w => {
        const content = renderWidget(w);
        if (!content) return null;
        const isDragging = dragId === w.id;
        const isOver = overId === w.id && dragId !== w.id;
        return <div
          key={w.id}
          draggable={editMode}
          onDragStart={e => { if (!editMode) return; setDragId(w.id); e.dataTransfer.effectAllowed = 'move'; }}
          onDragEnd={() => { setDragId(''); setOverId(''); }}
          onDragOver={e => { if (!editMode || !dragId) return; e.preventDefault(); setOverId(w.id); }}
          onDrop={e => { e.preventDefault(); moveWidget(dragId, w.id); setDragId(''); setOverId(''); }}
          className={cx(
            'min-w-0 transition-all',
            SIZE_SPAN[w.size],
            editMode && 'relative rounded-[2px] border border-dashed border-accent/50 p-1.5',
            isDragging && 'opacity-40',
            isOver && 'ring-2 ring-accent',
          )}
        >
          {editMode && (
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 rounded-[2px] bg-raised px-2 py-1">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                <LuGripVertical size={13} className="cursor-grab text-accent-strong" />
                <span className="truncate">{w.title || getWidgetMeta(w.type)?.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {(['small', 'medium', 'large', 'full'] as WidgetSize[]).map(sz => (
                  <button key={sz} type="button" onClick={() => patchWidget(w.id, { size: sz })}
                    className={cx('rounded-[2px] px-1.5 py-0.5 font-mono text-[9px] uppercase', w.size === sz ? 'bg-accent text-ink' : 'text-muted hover:text-fg')}>
                    {sz === 'small' ? 'S' : sz === 'medium' ? 'M' : sz === 'large' ? 'L' : 'Full'}
                  </button>
                ))}
                <button type="button" aria-label="Move up" onClick={() => stepWidget(w.id, -1)} className="p-1 text-muted hover:text-fg"><LuArrowUp size={12} /></button>
                <button type="button" aria-label="Move down" onClick={() => stepWidget(w.id, 1)} className="p-1 text-muted hover:text-fg"><LuArrowDown size={12} /></button>
                <button type="button" aria-label="Widget settings" onClick={() => setSettingsId(w.id)} className="p-1 text-muted hover:text-fg"><LuSettings2 size={12} /></button>
                <button type="button" aria-label="Hide widget" onClick={() => toggleHide(w.id)} className="p-1 text-muted hover:text-fg"><LuEyeOff size={12} /></button>
                <button type="button" aria-label="Remove widget" onClick={() => removeWidget(w.id)} className="p-1 text-bad hover:opacity-80"><LuTrash2 size={12} /></button>
              </div>
            </div>
          )}
          {content}
        </div>;
      })}
    </div>

    {showLib && (
      <WidgetLibraryModal
        widgets={widgets}
        onAdd={addWidget}
        onToggleHide={toggleHide}
        onRemove={removeWidget}
        onReset={resetLayout}
        onClose={() => setShowLib(false)}
      />
    )}
    {editingWidget && (
      <WidgetSettingsModal
        widget={editingWidget}
        data={data}
        onSave={patch => patchWidget(editingWidget.id, patch)}
        onHide={() => toggleHide(editingWidget.id)}
        onRemove={() => removeWidget(editingWidget.id)}
        onClose={() => setSettingsId('')}
      />
    )}
  </div>;
}
