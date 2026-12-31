import { useState } from 'react';
import {
  LuCalendarDays, LuClock, LuHistory, LuPause, LuPencil, LuPlay, LuPlus, LuRepeat, LuSearch,
} from 'react-icons/lu';
import * as A from '../core/actions';
import { addDays, fmtDate, monthEnd, monthStart, parse, today } from '../core/dates';
import { itemsBetween, itemsInMonth } from '../core/engine';
import { useStore } from '../core/store';
import type { CategoryKind, ISODate, Item } from '../core/types';
import { useUI } from '../ui/context';
import { catName, cats, repeatLabel } from '../ui/dialogs';
import { Badge, Bar, Button, Card, Check, cx, Empty, IconButton, Tabs } from '../ui/kit';
import { TaskRow } from '../ui/rows';

export function CategoryList({ kind, title }: { kind: CategoryKind; title: string }) {
  const { data } = useStore();
  const ui = useUI();
  return <Card title={title} action={<Button variant="quiet" onClick={() => ui.open({ kind: 'category', categoryKind: kind })}><LuPlus />New</Button>}>
    <div className="flex flex-wrap gap-2">
      {cats(data, kind).map(c => <Button key={c.id} className="!min-h-9" onClick={() => ui.open({ kind: 'category', categoryKind: kind, id: c.id })} title="Rename or delete">
        {c.name}<LuPencil className="text-muted" size={13} /></Button>)}
    </div>
  </Card>;
}

function CompactTaskRow({ item, categoryLabel }: { item: Item & { projected?: boolean }; categoryLabel?: string }) {
  const ui = useUI();
  const done = item.status === 'done';
  const late = item.status === 'pending' && item.date < today();
  return <li className="flex items-center gap-2 border-b border-line/70 py-2 last:border-0" data-testid="task-row">
    <Check checked={done} label={`${done ? 'Reopen' : 'Complete'} ${item.title}`} onClick={() => A.toggleDone(item)} />
    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ui.open({ kind: 'item', id: item.id, item })}>
      <div className={cx('truncate text-sm', done && 'text-muted line-through', item.status === 'skipped' && 'text-muted')}>{item.title}</div>
      <div className="flex flex-wrap items-center gap-x-2 font-mono text-[10px] text-muted">
        {categoryLabel && <span>{categoryLabel}</span>}
        <span className={late ? 'text-bad' : ''}>{item.date === '9999-12-31' ? 'Someday' : item.date === today() ? 'Today' : item.date === addDays(today(), 1) ? 'Tomorrow' : fmtDate(item.date)}</span>
        {item.preferredTime && <span><LuClock className="mr-0.5 inline" size={10} />{item.preferredTime}</span>}
        {item.durationMinutes ? <span>{item.durationMinutes} min</span> : null}
        {item.rec !== 'none' && <LuRepeat size={10} aria-label="Repeating" />}
      </div>
    </button>
    {late && <Badge tone="bad">Missed</Badge>}
    {item.status === 'skipped' && <Badge>Skipped</Badge>}
    {done && <Badge tone="good">Done</Badge>}
  </li>;
}

function ActivitiesView() {
  const { data } = useStore();
  const ui = useUI();
  const t = today();
  const [view, setView] = useState<'today' | 'week' | 'calendar'>('today');
  const [pickedDay, setPickedDay] = useState<ISODate>(t);

  const weekStart = addDays(t, -((parse(t).getDay() + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const monthItems = itemsInMonth(data, ui.month).filter(i => i.kind === 'task');
  const weekItems = itemsBetween(data, weekStart, addDays(weekStart, 6)).filter(i => i.kind === 'task');
  const todayItems = itemsBetween(data, t, t).filter(i => i.kind === 'task')
    .sort((a, b) => (a.preferredTime || '99:99').localeCompare(b.preferredTime || '99:99') || a.title.localeCompare(b.title));

  const byDate = new Map<ISODate, (Item & { projected?: boolean })[]>();
  for (const i of monthItems) {
    if (!byDate.has(i.date)) byDate.set(i.date, []);
    byDate.get(i.date)!.push(i);
  }

  const mStart = monthStart(ui.month);
  const mEnd = monthEnd(ui.month);
  const leading = (parse(mStart).getDay() + 6) % 7;
  const totalDays = Number(mEnd.slice(8, 10));
  const calCells: (ISODate | null)[] = [...Array(leading).fill(null), ...Array.from({ length: totalDays }, (_, i) => `${ui.month}-${String(i + 1).padStart(2, '0')}`)];

  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Tabs value={view} onChange={setView} options={[['today', 'Today'], ['week', 'This Week'], ['calendar', 'Calendar']]} />
      <Button variant="quiet" onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { start: pickedDay } })}><LuPlus size={13} />Add activity</Button>
    </div>

    {view === 'today' && <Card title={`Today · ${fmtDate(t)}`}>
      {todayItems.length ? <ul>{todayItems.map(i => <CompactTaskRow key={i.id} item={i} categoryLabel={catName(data, i.categoryId)} />)}</ul>
        : <Empty action={<Button onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { start: t } })}>Schedule for today</Button>}>No activities scheduled for today.</Empty>}
    </Card>}

    {view === 'week' && <>
      <div className="grid grid-cols-7 gap-1.5">
        {weekDays.map(d => {
          const cnt = weekItems.filter(i => i.date === d).length;
          const active = d === pickedDay;
          return <button key={d} type="button" onClick={() => setPickedDay(d)} className={cx(
            'flex flex-col items-center rounded-[2px] border py-2.5 px-1 text-center transition-colors',
            active ? 'border-accent bg-accent text-ink' : d === t ? 'border-accent/50 bg-surface text-fg' : 'border-line bg-surface text-fg hover:bg-raised/60',
          )}>
            <span className={cx('font-mono text-[9px] uppercase tracking-wider', active ? 'text-ink/85' : 'text-muted')}>{parse(d).toLocaleDateString('en-IN', { weekday: 'short' })}</span>
            <span className="mt-0.5 font-mono text-sm font-medium">{Number(d.slice(8, 10))}</span>
            <span className={cx('mt-0.5 font-mono text-[9px]', active ? 'text-ink/90' : cnt ? 'text-accent-strong' : 'text-muted/60')}>{cnt ? `${cnt}` : '·'}</span>
          </button>;
        })}
      </div>
      <Card title={`${parse(pickedDay).toLocaleDateString('en-IN', { weekday: 'long' })}, ${fmtDate(pickedDay)}${pickedDay === t ? ' · Today' : ''}`}>
        {(() => {
          const dayList = weekItems.filter(i => i.date === pickedDay).sort((a, b) => (a.preferredTime || '99:99').localeCompare(b.preferredTime || '99:99'));
          return dayList.length ? <ul>{dayList.map(i => <CompactTaskRow key={i.id} item={i} categoryLabel={catName(data, i.categoryId)} />)}</ul>
            : <Empty>No activities scheduled for this day.</Empty>;
        })()}
      </Card>
    </>}

    {view === 'calendar' && <>
      <Card title={parse(mStart).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}>
        <div className="mb-1.5 grid grid-cols-7 text-center font-mono text-[10px] uppercase tracking-wider text-muted">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d}>{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {calCells.map((d, idx) => {
            if (!d) return <div key={`e-${idx}`} />;
            const list = byDate.get(d) || [];
            const active = d === pickedDay;
            return <button key={d} type="button" onClick={() => setPickedDay(d)} className={cx(
              'flex min-h-11 flex-col items-center justify-center rounded-[2px] border text-center transition-colors',
              active ? 'border-accent bg-accent text-ink' : d === t ? 'border-accent/50 bg-bg text-fg' : 'border-line bg-bg/50 text-fg hover:bg-raised/60',
            )}>
              <span className="font-mono text-xs">{Number(d.slice(8, 10))}</span>
              {list.length > 0 && <span className={cx('mt-0.5 size-1.5 rounded-full', active ? 'bg-ink' : 'bg-accent-strong')} />}
            </button>;
          })}
        </div>
      </Card>
      <Card title={`Tasks on ${fmtDate(pickedDay)}`}>
        {(() => {
          const dayList = monthItems.filter(i => i.date === pickedDay).sort((a, b) => (a.preferredTime || '99:99').localeCompare(b.preferredTime || '99:99'));
          return dayList.length ? <ul>{dayList.map(i => <CompactTaskRow key={i.id} item={i} categoryLabel={catName(data, i.categoryId)} />)}</ul>
            : <Empty>No activities scheduled for {fmtDate(pickedDay)}.</Empty>;
        })()}
      </Card>
    </>}
  </div>;
}

export function Tasks() {
  const { data } = useStore();
  const ui = useUI();
  const [section, setSection] = useState<'today' | 'tomorrow' | 'someday' | 'activities' | 'all' | 'repeating' | 'history'>('today');
  const [search, setSearch] = useState('');
  const t = today();
  const tmr = addDays(t, 1);

  const todayItems = itemsBetween(data, t, t).filter(i => i.kind === 'task')
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.preferredTime || '99:99').localeCompare(b.preferredTime || '99:99') || a.title.localeCompare(b.title));
  const tomorrowItems = itemsBetween(data, tmr, tmr).filter(i => i.kind === 'task')
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.preferredTime || '99:99').localeCompare(b.preferredTime || '99:99') || a.title.localeCompare(b.title));
  const somedayItems = data.items.filter(i => i.kind === 'task' && i.status === 'pending' && i.date === '9999-12-31');
  const allMonth = itemsInMonth(data, ui.month).filter(i => i.kind === 'task');
  const series = data.series.filter(s => s.kind === 'task' && s.rec.freq !== 'none');
  const doneHistory = data.items.filter(i => i.kind === 'task' && i.status === 'done').sort((a, b) => (b.doneAt || b.date).localeCompare(a.doneAt || a.date));

  const tDone = todayItems.filter(i => i.status === 'done').length;
  const tLeft = todayItems.length - tDone;
  const tPct = todayItems.length ? Math.round((tDone / todayItems.length) * 100) : 0;

  const q = search.trim().toLowerCase();
  const match = (i: Item) => !q || i.title.toLowerCase().includes(q) || catName(data, i.categoryId).toLowerCase().includes(q);
  const shownToday = todayItems.filter(match);
  const shownTomorrow = tomorrowItems.filter(match);
  const shownSomeday = somedayItems.filter(match);
  const defaultAddDate = section === 'tomorrow' ? tmr : section === 'someday' ? '9999-12-31' : t;

  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Tasks · {fmtDate(t)}</div>
      <Button variant="primary" onClick={() => ui.open({ kind: 'series', type: 'task', prefill: section === 'someday' ? { someday: true, start: '9999-12-31' } : { start: defaultAddDate } })}>
        <LuPlus size={14} />{section === 'tomorrow' ? 'Add for Tomorrow' : section === 'someday' ? 'Add Someday Task' : 'Add Task'}
      </Button>
    </div>

    {/* Today's Overview Strip */}
    <div className="rounded-[2px] border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
        <span className="uppercase tracking-[0.12em] text-muted">Today&apos;s Overview</span>
        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-fg"><strong>{todayItems.length}</strong> total</span>
          <span className="text-accent-strong"><strong>{tDone}</strong> done</span>
          <span className="text-muted"><strong>{tLeft}</strong> left</span>
          <span className="text-fg">{tPct}%</span>
        </div>
      </div>
      <div className="mt-2"><Bar value={tDone} max={todayItems.length || 1} /></div>
    </div>

    {/* Search & View Switcher */}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="relative min-w-0 flex-1 sm:max-w-xs">
        <LuSearch size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
        <input aria-label="Search tasks" placeholder="Filter tasks…" value={search} onChange={(e: any) => setSearch(e.target.value)}
          className="min-h-9 w-full rounded-[2px] border border-line bg-surface pl-8 pr-3 text-xs text-fg outline-none focus:border-accent" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button variant={section === 'today' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('today')}>Today ({todayItems.length})</Button>
        <Button variant={section === 'tomorrow' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('tomorrow')}>Tomorrow ({tomorrowItems.length})</Button>
        <Button variant={section === 'someday' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('someday')}>Someday ({somedayItems.length})</Button>
        <Button variant={section === 'activities' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('activities')}><LuCalendarDays size={12} />Schedule</Button>
        <Button variant={section === 'all' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('all')}>All</Button>
        <Button variant={section === 'repeating' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('repeating')}><LuRepeat size={12} />Repeating ({series.length})</Button>
        <Button variant={section === 'history' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('history')}><LuHistory size={12} />History</Button>
      </div>
    </div>

    {section === 'today' && <>
      <Card title={`Today's tasks (${shownToday.length})`}>
        {shownToday.length
          ? <ul>{shownToday.map(i => <CompactTaskRow key={i.id} item={i} categoryLabel={catName(data, i.categoryId)} />)}</ul>
          : <Empty action={<Button onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { start: t } })}>Add task</Button>}>
              {q ? 'No tasks match your filter.' : 'No tasks scheduled for today.'}
            </Empty>}
      </Card>
      {shownSomeday.length > 0 && (
        <Card title={`Someday · No date (${shownSomeday.length})`}>
          <ul>{shownSomeday.map(i => <CompactTaskRow key={i.id} item={i} categoryLabel={catName(data, i.categoryId)} />)}</ul>
        </Card>
      )}
      {(() => {
        const unscheduled = series.filter(s => s.status === 'active' && s.rec.freq === 'multi_weekly' && !s.rec.weekdays?.length);
        if (!unscheduled.length) return null;
        return <Card title={`Pick weekdays (${unscheduled.length} unscheduled)`}>
          <ul className="divide-y divide-line">{unscheduled.map(s => <li key={s.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-fg">{s.title}</div>
              <div className="font-mono text-[10px] text-muted">{s.rec.count || 2} days/week · no weekdays selected yet</div>
            </div>
            <Button variant="ghost" className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => ui.open({ kind: 'series', type: 'task', id: s.id })}>Pick days</Button>
          </li>)}</ul>
        </Card>;
      })()}
    </>}

    {section === 'tomorrow' && <Card title={`Tomorrow's tasks · ${fmtDate(tmr)} (${shownTomorrow.length})`}>
      {shownTomorrow.length
        ? <ul>{shownTomorrow.map(i => <CompactTaskRow key={i.id} item={i} categoryLabel={catName(data, i.categoryId)} />)}</ul>
        : <Empty action={<Button onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { start: tmr } })}>Add for tomorrow</Button>}>
            {q ? 'No tasks match your filter.' : 'No tasks scheduled for tomorrow.'}
          </Empty>}
    </Card>}

    {section === 'someday' && <Card title={`Someday · Unspecified date (${shownSomeday.length})`}>
      {shownSomeday.length
        ? <ul>{shownSomeday.map(i => <CompactTaskRow key={i.id} item={i} categoryLabel={catName(data, i.categoryId)} />)}</ul>
        : <Empty action={<Button onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { someday: true, start: '9999-12-31' } })}>Add someday task</Button>}>
            {q ? 'No tasks match your filter.' : 'Add tasks you want to do eventually with no fixed due date.'}
          </Empty>}
    </Card>}

    {section === 'activities' && <ActivitiesView />}

    {section === 'all' && <Card title={`All tasks · ${fmtDate(monthStart(ui.month))} – ${fmtDate(monthEnd(ui.month))}`}>
      {(() => {
        const shown = allMonth.filter(i => !q || i.title.toLowerCase().includes(q) || catName(data, i.categoryId).toLowerCase().includes(q));
        return shown.length ? <ul>{shown.map(i => <TaskRow key={i.id} item={i} data={data} />)}</ul>
          : <Empty>No tasks match in this month.</Empty>;
      })()}
    </Card>}

    {section === 'repeating' && <Card title="Recurring task schedules">
      {series.length ? <ul className="divide-y divide-line">{series.map(s => <li key={s.id} className="flex items-center gap-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-medium text-fg">{s.title}</span>
            {s.status === 'paused' && <Badge tone="warn">Paused</Badge>}
            {s.rec.until && s.rec.until < t && <Badge>Ended</Badge>}
          </div>
          <div className="font-mono text-[11px] text-muted">{repeatLabel(s.rec)} · {catName(data, s.categoryId)} · since {fmtDate(s.start)}</div>
        </div>
        <IconButton label={s.status === 'paused' ? `Resume ${s.title}` : `Pause ${s.title}`} onClick={() => A.setSeriesStatus(s.id, s.status === 'paused' ? 'active' : 'paused')}>
          {s.status === 'paused' ? <LuPlay size={14} /> : <LuPause size={14} />}
        </IconButton>
        <IconButton label={`Edit ${s.title}`} onClick={() => ui.open({ kind: 'series', type: 'task', id: s.id })}><LuPencil size={14} /></IconButton>
      </li>)}</ul> : <Empty>Tasks you set to repeat are listed here.</Empty>}
    </Card>}

    {section === 'history' && <Card title={`Completed history (${doneHistory.length})`}>
      {doneHistory.length ? <ul>{doneHistory.slice(0, 80).map(i => <CompactTaskRow key={i.id} item={i} categoryLabel={catName(data, i.categoryId)} />)}</ul>
        : <Empty>Completed tasks are kept here permanently.</Empty>}
    </Card>}
  </div>;
}
