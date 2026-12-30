import { useState } from 'react';
import {
  LuCalendarDays, LuChevronDown, LuChevronRight, LuClock, LuFolderOpen,
  LuHeart, LuHistory, LuHouse, LuPause, LuPencil, LuPlay, LuPlus, LuRepeat,
  LuSearch, LuShoppingBag, LuSparkles, LuTrash2, LuUser, LuUtensils, LuWallet, LuBookOpen, LuCalendarCheck,
} from 'react-icons/lu';
import * as A from '../core/actions';
import { addDays, fmtDate, monthEnd, monthOf, monthStart, parse, today } from '../core/dates';
import { itemsBetween, itemsInMonth } from '../core/engine';
import { readLocal, writeLocal } from '../core/settings';
import { useStore } from '../core/store';
import type { Category, CategoryKind, ISODate, Item } from '../core/types';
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

const catIcon = (name: string) => {
  const n = name.toLowerCase();
  if (n.includes('cook') || n.includes('food') || n.includes('dish')) return LuUtensils;
  if (n.includes('shop') || n.includes('grocer')) return LuShoppingBag;
  if (n.includes('health') || n.includes('fit')) return LuHeart;
  if (n.includes('finan')) return LuWallet;
  if (n.includes('learn')) return LuBookOpen;
  if (n.includes('appoint')) return LuCalendarCheck;
  if (n.includes('care')) return LuSparkles;
  if (n.includes('waste')) return LuTrash2;
  if (n.includes('clean') || n.includes('dust') || n.includes('floor') || n.includes('bath') || n.includes('bed') || n.includes('living') || n.includes('kitchen') || n.includes('laundry')) return LuHouse;
  return LuFolderOpen;
};

const groupOf = (c: Category): 'household' | 'personal' => {
  if (c.group) return c.group;
  const n = c.name.toLowerCase();
  if (c.id === 'task-care' || c.id.startsWith('pers-') || /health|fitness|personal|finance|learning|appointment|shopping/.test(n) && !n.includes('grocery')) return 'personal';
  return 'household';
};

function CompactTaskRow({ item }: { item: Item & { projected?: boolean } }) {
  const ui = useUI();
  const done = item.status === 'done';
  const late = item.status === 'pending' && item.date < today();
  return <li className="flex items-center gap-2 border-b border-line/70 py-1.5 last:border-0" data-testid="task-row">
    <Check checked={done} label={`${done ? 'Reopen' : 'Complete'} ${item.title}`} onClick={() => A.toggleDone(item)} />
    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ui.open({ kind: 'item', id: item.id, item })}>
      <div className={cx('truncate text-sm', done && 'text-muted line-through', item.status === 'skipped' && 'text-muted')}>{item.title}</div>
      <div className="flex flex-wrap items-center gap-x-2 font-mono text-[10px] text-muted">
        <span className={late ? 'text-bad' : ''}>{item.date === today() ? 'Today' : fmtDate(item.date)}</span>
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

const EXPANDED_KEY = 'life-os:expanded-cats';

function CategoryGrid({ group, search, todayItems, upcomingItems }: {
  group: 'household' | 'personal';
  search: string;
  todayItems: (Item & { projected?: boolean })[];
  upcomingItems: (Item & { projected?: boolean })[];
}) {
  const { data } = useStore();
  const ui = useUI();
  const [expanded, setExpanded] = useState<string[]>(() => readLocal<string[]>(EXPANDED_KEY, []));
  const toggle = (id: string) => setExpanded(cur => {
    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    writeLocal(EXPANDED_KEY, next);
    return next;
  });

  const q = search.trim().toLowerCase();
  const list = cats(data, 'task').filter(c => groupOf(c) === group);
  const filtered = q ? list.filter(c =>
    c.name.toLowerCase().includes(q) ||
    [...todayItems, ...upcomingItems].some(i => i.categoryId === c.id && i.title.toLowerCase().includes(q)),
  ) : list;

  return <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
    {filtered.map(c => {
      const Icon = catIcon(c.name);
      const tItems = todayItems.filter(i => i.categoryId === c.id);
      const uItems = upcomingItems.filter(i => i.categoryId === c.id);
      const allCat = [...tItems, ...uItems].sort((a, b) => a.date.localeCompare(b.date) || (a.preferredTime || '99:99').localeCompare(b.preferredTime || '99:99'));
      const shownCat = q ? allCat.filter(i => i.title.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)) : allCat;
      const doneCount = tItems.filter(i => i.status === 'done').length;
      const isOpen = expanded.includes(c.id) || !!q;
      const next = uItems.find(i => i.status === 'pending' && i.date > today());

      return <section key={c.id} className={cx('flex min-w-0 flex-col rounded-[2px] border transition-colors', isOpen ? 'border-accent/60 bg-surface sm:col-span-2 lg:col-span-3' : 'border-line bg-surface hover:border-muted/60')}>
        <button type="button" aria-expanded={isOpen} onClick={() => toggle(c.id)} className="flex w-full items-center gap-3 p-3.5 text-left">
          <span className={cx('grid size-8 shrink-0 place-items-center rounded-[2px]', tItems.length ? 'bg-accent/15 text-accent-strong' : 'bg-bg text-muted')}>
            <Icon size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-fg">{c.name}</div>
            <div className="mt-0.5 truncate font-mono text-[10px] text-muted">
              {tItems.length ? `${tItems.length} today · ${doneCount}/${tItems.length} done` : next ? `Next: ${fmtDate(next.date)}` : 'No tasks today'}
            </div>
          </div>
          {tItems.length > 0 && <Badge tone={doneCount === tItems.length ? 'good' : 'warn'}>{tItems.length - doneCount} left</Badge>}
          {isOpen ? <LuChevronDown size={15} className="shrink-0 text-muted" /> : <LuChevronRight size={15} className="shrink-0 text-muted" />}
        </button>

        {isOpen && <div className="border-t border-line bg-bg/40 px-3.5 pb-3 pt-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Today &amp; next 7 days</span>
            <div className="flex gap-1.5">
              <Button variant="quiet" className="!min-h-7 !px-2 !text-[10px]" onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { categoryId: c.id, start: today() } })}><LuPlus size={12} />Add</Button>
              <IconButton label={`Edit ${c.name}`} className="!size-7" onClick={() => ui.open({ kind: 'category', categoryKind: 'task', id: c.id })}><LuPencil size={12} /></IconButton>
            </div>
          </div>
          {shownCat.length ? <ul>{shownCat.map(i => <CompactTaskRow key={i.id} item={i} />)}</ul>
            : <p className="py-2 text-xs text-muted">No tasks scheduled in this category for today or the next 7 days.</p>}
        </div>}
      </section>;
    })}
  </div>;
}

function ActivitiesView() {
  const { data } = useStore();
  const ui = useUI();
  const t = today();
  const [view, setView] = useState<'today' | 'week' | 'calendar'>('today');
  const [pickedDay, setPickedDay] = useState<ISODate>(t);

  // Monday of the current week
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
      {todayItems.length ? <ul>{todayItems.map(i => <CompactTaskRow key={i.id} item={i} />)}</ul>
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
          return dayList.length ? <ul>{dayList.map(i => <CompactTaskRow key={i.id} item={i} />)}</ul>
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
          return dayList.length ? <ul>{dayList.map(i => <CompactTaskRow key={i.id} item={i} />)}</ul>
            : <Empty>No activities scheduled for {fmtDate(pickedDay)}.</Empty>;
        })()}
      </Card>
    </>}
  </div>;
}

export function Tasks() {
  const { data } = useStore();
  const ui = useUI();
  const [section, setSection] = useState<'home' | 'personal' | 'activities' | 'all' | 'repeating' | 'history'>('home');
  const [search, setSearch] = useState('');
  const t = today();

  const todayItems = itemsBetween(data, t, t).filter(i => i.kind === 'task');
  const upcomingItems = itemsBetween(data, addDays(t, 1), addDays(t, 7)).filter(i => i.kind === 'task');
  const allMonth = itemsInMonth(data, ui.month).filter(i => i.kind === 'task');
  const series = data.series.filter(s => s.kind === 'task' && s.rec.freq !== 'none');
  const doneHistory = data.items.filter(i => i.kind === 'task' && i.status === 'done').sort((a, b) => (b.doneAt || b.date).localeCompare(a.doneAt || a.date));

  const tDone = todayItems.filter(i => i.status === 'done').length;
  const tLeft = todayItems.length - tDone;
  const tPct = todayItems.length ? Math.round((tDone / todayItems.length) * 100) : 0;

  const defaultCatForSection = (sec: typeof section) => {
    const grp = sec === 'personal' ? 'personal' : 'household';
    return cats(data, 'task').find(c => groupOf(c) === grp)?.id ?? cats(data, 'task')[0]?.id ?? '';
  };

  const navCards: { id: typeof section; label: string; meta: string; icon: any }[] = [
    { id: 'home', label: 'Home', meta: 'Household', icon: LuHouse },
    { id: 'personal', label: 'Personal', meta: 'Life & habits', icon: LuUser },
    { id: 'activities', label: 'Activities', meta: 'Today · Week · Cal', icon: LuCalendarDays },
  ];

  return <div className="flex flex-col gap-3">
    {/* Top Navigation Cards + Add Task */}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Tasks &amp; Routines</div>
      <Button variant="primary" onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { categoryId: defaultCatForSection(section), start: t } })}>
        <LuPlus size={14} />Add Task
      </Button>
    </div>

    <div className="grid grid-cols-3 gap-2">
      {navCards.map(c => {
        const active = section === c.id;
        return <button key={c.id} type="button" aria-pressed={active} onClick={() => setSection(c.id)}
          className={cx('flex min-w-0 flex-col justify-between rounded-[2px] border p-3 text-left transition-colors',
            active ? 'border-accent bg-accent text-ink' : 'border-line bg-surface text-fg hover:border-muted/60')}>
          <c.icon size={15} className={active ? 'text-ink' : 'text-accent-strong'} />
          <div className="mt-2">
            <div className={cx('truncate font-mono text-[10px] font-medium uppercase tracking-[0.12em]', active ? 'text-ink' : 'text-fg')}>{c.label}</div>
            <div className={cx('hidden truncate font-mono text-[10px] sm:block', active ? 'text-ink/85' : 'text-muted')}>{c.meta}</div>
          </div>
        </button>;
      })}
    </div>

    {/* Compact Today's Overview Strip */}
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

    {/* Secondary quick links & Search */}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="relative min-w-0 flex-1 sm:max-w-xs">
        <LuSearch size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
        <input aria-label="Search tasks or categories" placeholder="Filter tasks or categories…" value={search} onChange={(e: any) => setSearch(e.target.value)}
          className="min-h-9 w-full rounded-[2px] border border-line bg-surface pl-8 pr-3 text-xs text-fg outline-none focus:border-accent" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button variant={section === 'all' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('all')}>View All Tasks</Button>
        <Button variant={section === 'repeating' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('repeating')}><LuRepeat size={12} />Repeating ({series.length})</Button>
        <Button variant={section === 'history' ? 'primary' : 'quiet'} className="!min-h-8 !px-2.5 !text-[10px]" onClick={() => setSection('history')}><LuHistory size={12} />History</Button>
      </div>
    </div>

    {section === 'home' && <>
      <Card title={`Today's tasks (${todayItems.length})`} action={<Button variant="quiet" className="!min-h-7 !px-2 !text-[10px]" onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { categoryId: defaultCatForSection('home'), start: t } })}><LuPlus size={12} />Add</Button>}>
        {todayItems.length
          ? <ul>{todayItems.slice().sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.preferredTime || '99:99').localeCompare(b.preferredTime || '99:99') || a.title.localeCompare(b.title)).map(i => <CompactTaskRow key={i.id} item={i} />)}</ul>
          : <Empty>No tasks scheduled for today.</Empty>}
      </Card>
      <CategoryGrid group="household" search={search} todayItems={todayItems} upcomingItems={upcomingItems} />
      <Button variant="quiet" className="self-start !text-xs" onClick={() => ui.open({ kind: 'category', categoryKind: 'task' })}><LuPlus size={13} />Manage categories</Button>
    </>}

    {section === 'personal' && <>
      <CategoryGrid group="personal" search={search} todayItems={todayItems} upcomingItems={upcomingItems} />
      <Button variant="quiet" className="self-start !text-xs" onClick={() => ui.open({ kind: 'category', categoryKind: 'task' })}><LuPlus size={13} />Manage categories</Button>
    </>}

    {section === 'activities' && <ActivitiesView />}

    {section === 'all' && <Card title={`All tasks · ${fmtDate(monthStart(ui.month))} – ${fmtDate(monthEnd(ui.month))}`}>
      {(() => {
        const q = search.trim().toLowerCase();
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
      {doneHistory.length ? <ul>{doneHistory.slice(0, 80).map(i => <CompactTaskRow key={i.id} item={i} />)}</ul>
        : <Empty>Completed tasks are kept here permanently.</Empty>}
    </Card>}
  </div>;
}
