import { useState } from 'react';
import { LuPencil, LuPlus } from 'react-icons/lu';
import * as A from '../core/actions';
import { fmtDate, monthOf, parse, today } from '../core/dates';
import { itemsInMonth } from '../core/engine';
import { useStore } from '../core/store';
import type { CategoryKind } from '../core/types';
import { useUI } from '../ui/context';
import { catName, cats, repeatLabel } from '../ui/dialogs';
import { Badge, Button, Card, Empty, IconButton, Tabs } from '../ui/kit';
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

function Activities() {
  const { data } = useStore();
  const ui = useUI();
  const addToday = (name: string, categoryId: string) => {
    A.saveSeries({ ...A.blankDetails(), id: A.uid(), kind: 'task', title: name, categoryId, rec: { freq: 'none' }, start: today(), from: today(), status: 'active', createdAt: new Date().toISOString() });
    ui.toast(`“${name}” added to today`);
  };
  return <div className="flex flex-col gap-4">
    <p className="text-sm text-muted">Add an activity to today in one tap, or press Repeat to put it on a schedule.</p>
    <div className="grid items-start gap-4 md:grid-cols-2">
      {cats(data, 'task').map(c => <Card key={c.id} title={c.name} action={<div className="flex">
        <IconButton label={`Add activity to ${c.name}`} onClick={() => ui.open({ kind: 'activity', categoryId: c.id })}><LuPlus /></IconButton>
        <IconButton label={`Rename or delete ${c.name}`} onClick={() => ui.open({ kind: 'category', categoryKind: 'task', id: c.id })}><LuPencil /></IconButton></div>}>
        <ul>{data.activities.filter(a => a.categoryId === c.id).map(a => <li key={a.id} className="flex items-center gap-1 border-b border-line py-1 last:border-0">
          <span className="min-w-0 flex-1 truncate text-sm">{a.name}</span>
          <Button variant="quiet" className="!px-2 !text-xs" onClick={() => addToday(a.name, c.id)} aria-label={`Add ${a.name} to today`}>+ Today</Button>
          <Button variant="quiet" className="!px-2 !text-xs" aria-label={`Repeat ${a.name}`} onClick={() => ui.open({ kind: 'series', type: 'task', prefill: { title: a.name, categoryId: c.id, freq: 'weekly' } })}>Repeat</Button>
          <IconButton label={`Edit ${a.name}`} onClick={() => ui.open({ kind: 'activity', id: a.id })}><LuPencil size={14} /></IconButton>
        </li>)}</ul>
        {!data.activities.some(a => a.categoryId === c.id) && <Empty>No activities yet.</Empty>}
      </Card>)}
    </div>
    <Button className="self-start" onClick={() => ui.open({ kind: 'category', categoryKind: 'task' })}><LuPlus />New category</Button>
    <CategoryList kind="type" title="Task types" />
  </div>;
}

export function Tasks() {
  const { data } = useStore();
  const ui = useUI();
  const [tab, setTab] = useState('list');
  const [f, setF] = useState({ category: '', status: '', priority: '', date: '' });
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const date = monthOf(f.date || '') === ui.month ? f.date : '';
  const all = itemsInMonth(data, ui.month).filter(i => i.kind === 'task');
  const shown = all.filter(i => (!f.category || i.categoryId === f.category) && (!f.status || i.status === f.status) && (!f.priority || i.priority === f.priority) && (!date || i.date === date));
  const t = today();
  // today first, then upcoming, then earlier days, newest first
  const days = [...new Set(shown.map(i => i.date))].sort((a, b) => Number(a < t) - Number(b < t) || (a < t ? b.localeCompare(a) : a.localeCompare(b)));
  const series = data.series.filter(s => s.kind === 'task' && s.rec.freq !== 'none');
  const select = 'min-h-10 min-w-0 rounded-lg border border-line bg-surface px-2 text-sm';

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Tabs value={tab} onChange={setTab} options={[['list', 'Tasks'], ['activities', 'Activities'], ['repeating', 'Repeating']]} />
      <Button variant="primary" onClick={() => ui.open({ kind: 'series', type: 'task' })}><LuPlus />New task</Button>
    </div>
    {tab === 'list' && <>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <select aria-label="Filter by category" className={select} value={f.category} onChange={set('category')}><option value="">All categories</option>{cats(data, 'task').map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select aria-label="Filter by status" className={select} value={f.status} onChange={set('status')}><option value="">Any status</option><option value="pending">Pending</option><option value="done">Completed</option><option value="skipped">Skipped</option></select>
        <select aria-label="Filter by priority" className={select} value={f.priority} onChange={set('priority')}><option value="">Any priority</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
        <input aria-label="Filter by date" type="date" className={select} value={date} onChange={(e: any) => { set('date')(e); if (e.target.value) ui.setMonth(monthOf(e.target.value)); }} />
        {(f.category || f.status || f.priority || date) && <Button variant="quiet" onClick={() => setF({ category: '', status: '', priority: '', date: '' })}>Clear filters</Button>}
      </div>
      <p className="text-xs text-muted">{shown.filter(i => i.status === 'done').length} of {shown.length} completed</p>
      {days.map(d => <Card key={d} title={`${parse(d).toLocaleDateString('en-IN', { weekday: 'long' })}, ${fmtDate(d)}${d === t ? ' · Today' : ''}`}>
        <ul>{shown.filter(i => i.date === d).map(i => <TaskRow key={i.id} item={i} data={data} showDate={false} />)}</ul>
      </Card>)}
      {!days.length && <Card><Empty action={<Button onClick={() => setTab('activities')}>Choose from activities</Button>}>{all.length ? 'No tasks match these filters.' : 'No tasks in this month yet.'}</Empty></Card>}
    </>}
    {tab === 'activities' && <Activities />}
    {tab === 'repeating' && <Card title="Repeating tasks">
      {series.length ? <ul>{series.map(s => <li key={s.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
        <div className="min-w-0 flex-1"><div className="truncate text-sm">{s.title}</div><div className="text-xs text-muted">{repeatLabel(s.rec)} · {catName(data, s.categoryId)} · since {fmtDate(s.start)}</div></div>
        {s.rec.until && s.rec.until < t && <Badge>Ended</Badge>}
        <IconButton label={`Edit ${s.title}`} onClick={() => ui.open({ kind: 'series', type: 'task', id: s.id })}><LuPencil /></IconButton>
      </li>)}</ul> : <Empty>Tasks you set to repeat are listed here.</Empty>}
    </Card>}
  </div>;
}
