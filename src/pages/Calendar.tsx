import { useEffect, useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuPlus } from 'react-icons/lu';
import { addDays, fmtDate, monthEnd, monthOf, monthStart, parse, today } from '../core/dates';
import { itemsBetween } from '../core/engine';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { catName } from '../ui/dialogs';
import { Button, Card, cx, Empty, IconButton, Tabs } from '../ui/kit';
import { DueRow, ReminderRow, TaskRow } from '../ui/rows';

export function Calendar() {
  const { data } = useStore();
  const ui = useUI();
  const [view, setView] = useState('month');
  const [day, setDay] = useState(monthOf(today()) === ui.month ? today() : ui.month + '-01');
  const [show, setShow] = useState({ task: true, bill: true, sub: true, vehicle: true } as Record<string, boolean>);
  // the header month selector moves the calendar too
  useEffect(() => { if (monthOf(day) !== ui.month) setDay(monthOf(today()) === ui.month ? today() : ui.month + '-01'); }, [ui.month]);
  const pick = (d: string) => { setDay(d); if (monthOf(d) !== ui.month) ui.setMonth(monthOf(d)); };

  const monday = (d: string) => addDays(d, -((parse(d).getDay() + 6) % 7));
  const first = view === 'month' ? monday(monthStart(ui.month)) : view === 'week' ? monday(day) : day;
  const last = view === 'month' ? addDays(monday(monthEnd(ui.month)), 6) : view === 'week' ? addDays(first, 6) : day;
  const items = itemsBetween(data, first, last).filter(i => show[i.kind]);
  const reminders = show.vehicle ? data.reminders.filter(r => r.status === 'open' && r.dueDate >= first && r.dueDate <= last) : [];
  const on = (d: string) => ({ items: items.filter(i => i.date === d), reminders: reminders.filter(r => r.dueDate === d) });
  const dates: string[] = []; for (let d = first; d <= last; d = addDays(d, 1)) dates.push(d);
  const step = view === 'week' ? 7 : 1;
  const dot: Record<string, string> = { task: 'bg-accent', bill: 'bg-warn', sub: 'bg-fg', vehicle: 'bg-bad' };

  const Day = ({ date }: { date: string }) => {
    const { items, reminders } = on(date);
    const tasks = items.filter(i => i.kind === 'task'), dues = items.filter(i => i.kind !== 'task');
    return <Card title={`${parse(date).toLocaleDateString('en-IN', { weekday: 'long' })}, ${fmtDate(date)}`}
      action={<Button variant="quiet" onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { start: date } })}><LuPlus />Task</Button>}>
      {tasks.length > 0 && <ul>{tasks.map(i => <TaskRow key={i.id} item={i} data={data} showDate={false} />)}</ul>}
      {dues.length > 0 && <ul>{dues.map(i => <DueRow key={i.id} item={i} />)}</ul>}
      {reminders.length > 0 && <ul>{reminders.map(r => <ReminderRow key={r.id} r={r} data={data} />)}</ul>}
      {!items.length && !reminders.length && <Empty>Nothing on this day.</Empty>}
    </Card>;
  };

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Tabs value={view} onChange={setView} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} />
      {view !== 'month' && <div className="flex items-center gap-1">
        <IconButton label={`Previous ${view}`} onClick={() => pick(addDays(day, -step))}><LuChevronLeft /></IconButton>
        <span className="text-sm">{view === 'day' ? fmtDate(day) : `${fmtDate(first)} – ${fmtDate(last)}`}</span>
        <IconButton label={`Next ${view}`} onClick={() => pick(addDays(day, step))}><LuChevronRight /></IconButton>
      </div>}
      <div className="flex flex-wrap gap-1">
        {[['task', 'Tasks'], ['bill', 'Bills'], ['sub', 'Renewals'], ['vehicle', 'Vehicle']].map(([k, label]) =>
          <button key={k} type="button" aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })}
            className={cx('flex min-h-9 items-center gap-2 rounded-lg border border-line px-2.5 text-xs', show[k] ? 'text-fg' : 'text-muted opacity-50')}>
            <span className={cx('size-2 rounded-full', dot[k])} />{label}</button>)}
      </div>
    </div>
    {view === 'month' && <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="grid grid-cols-7 border-b border-line text-center text-xs text-muted">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <div key={d} className="py-2">{d}</div>)}</div>
      <div className="grid grid-cols-7">{dates.map(d => {
        const e = on(d);
        const entries = [...e.items.map(i => ({ k: i.kind, label: i.title, done: i.status === 'done' })), ...e.reminders.map(r => ({ k: 'vehicle', label: catName(data, r.typeId), done: false }))];
        return <button type="button" key={d} data-date={d} aria-label={`${fmtDate(d)}, ${entries.length} entries`} onClick={() => pick(d)}
          className={cx('flex min-h-14 min-w-0 flex-col gap-1 border-b border-r border-line p-1 text-left sm:min-h-24 sm:p-1.5 [&:nth-child(7n)]:border-r-0', monthOf(d) !== ui.month && 'opacity-35', d === day && 'bg-raised')}>
          <span className={cx('grid size-6 place-items-center rounded-full text-xs tabular-nums', d === today() && 'bg-accent font-semibold text-ink')}>{Number(d.slice(8))}</span>
          <span className="flex flex-wrap gap-0.5 sm:hidden">{entries.slice(0, 6).map((x, i) => <span key={i} className={cx('size-1.5 rounded-full', dot[x.k])} />)}</span>
          {entries.slice(0, 3).map((x, i) => <span key={i} className={cx('hidden w-full items-center gap-1 text-[11px] sm:flex', x.done && 'text-muted line-through')}>
            <span className={cx('size-1.5 shrink-0 rounded-full', dot[x.k])} /><span className="truncate">{x.label}</span></span>)}
          {entries.length > 3 && <span className="hidden text-[11px] text-muted sm:block">+{entries.length - 3} more</span>}
        </button>;
      })}</div>
    </div>}
    {view === 'week' ? dates.map(d => <Day key={d} date={d} />) : <Day date={day} />}
  </div>;
}
