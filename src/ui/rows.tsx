/** Rows shared by the dashboard, task list, finance, subscriptions and calendar. */
import { LuBell, LuPencil, LuRepeat, LuWrench } from 'react-icons/lu';
import * as A from '../core/actions';
import { diffDays, relDate, today } from '../core/dates';
import { money } from '../core/settings';
import type { Data, Item, Reminder } from '../core/types';
import { useUI } from './context';
import { catName } from './dialogs';
import { Badge, Button, Check, cx, IconButton } from './kit';

export function TaskRow({ item, data, showDate = true }: { item: Item & { projected?: boolean }; data: Data; showDate?: boolean }) {
  const ui = useUI();
  const done = item.status === 'done';
  const late = item.status === 'pending' && item.date < today();
  return <li className="flex items-center gap-1 border-b border-line py-1 last:border-0" data-testid="task-row">
    <Check checked={done} label={`${done ? 'Reopen' : 'Complete'} ${item.title}`} onClick={() => A.toggleDone(item)} />
    <button type="button" className="min-w-0 flex-1 py-1.5 text-left" onClick={() => ui.open({ kind: 'item', id: item.id, item })}>
      <div className={cx('truncate text-sm', done && 'text-muted line-through', item.status === 'skipped' && 'text-muted')}>{item.title}</div>
      <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
        <span>{catName(data, item.categoryId)}</span>
        {showDate && <span className={late ? 'text-bad' : ''}>{relDate(item.date)}</span>}
        {item.preferredTime && <span className="font-mono text-[11px]">{item.preferredTime}</span>}
        {item.durationMinutes ? <span className="font-mono text-[11px]">{item.durationMinutes} min</span> : null}
        {item.rec !== 'none' && <LuRepeat aria-label="Repeating" />}
        {item.remind && <LuBell aria-label="Reminder set" />}
        {item.status === 'skipped' && <span>Skipped</span>}
      </div>
    </button>
    {item.priority === 'high' && <Badge tone="warn">High</Badge>}
    {late && <Button variant="quiet" className="!px-2 !text-xs" onClick={() => A.setItemStatus(item, 'skipped')}>Skip</Button>}
  </li>;
}

/** A bill or subscription charge. */
export function DueRow({ item }: { item: Item & { projected?: boolean } }) {
  const ui = useUI();
  const paid = item.status === 'done';
  const days = diffDays(today(), item.date);
  return <li className="flex items-center gap-3 border-b border-line py-2.5 last:border-0" data-testid="due-row">
    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ui.open({ kind: 'item', id: item.id, item })}>
      <div className="truncate text-sm">{item.title}</div>
      <div className={cx('text-xs', !paid && item.status === 'pending' && days < 0 ? 'text-bad' : 'text-muted')}>
        {paid ? `Paid ${relDate(item.paidOn || item.date)}` : item.status === 'skipped' ? `Skipped · ${relDate(item.date)}` : days < 0 ? `Overdue since ${relDate(item.date)}` : `Due ${relDate(item.date)}`}
      </div>
    </button>
    <span className="text-sm tabular-nums">{money(paid ? item.paidAmount ?? item.amount : item.amount)}</span>
    {paid ? <Button variant="quiet" className="!min-h-9 !text-xs" onClick={() => A.setItemStatus(item, 'pending')}>Undo</Button>
      : item.status === 'pending' && <Button className="!min-h-9 !text-xs" onClick={() => ui.open({ kind: 'pay', item })}>Mark paid</Button>}
  </li>;
}

export function reminderState(r: Reminder, data: Data) {
  const v = data.vehicles.find(x => x.id === r.vehicleId);
  const days = r.dueDate ? diffDays(today(), r.dueDate) : null;
  const km = r.dueKm && v ? r.dueKm - v.odometer : null;
  const tone = (days !== null && days < 0) || (km !== null && km <= 0) ? 'bad' : (days !== null && days <= 30) || (km !== null && km <= 500) ? 'warn' : 'plain';
  const parts = [r.dueDate && relDate(r.dueDate), r.dueKm ? `${r.dueKm.toLocaleString('en-IN')} km${km !== null ? (km > 0 ? ` (${km.toLocaleString('en-IN')} to go)` : ' (reached)') : ''}` : ''].filter(Boolean);
  // rough ordering: treat 1 km as 1/30 of a day
  const rank = Math.min(days ?? 1e9, km !== null ? km / 30 : 1e9);
  return { v, tone, text: parts.join(' · '), rank };
}

export function ReminderRow({ r, data }: { r: Reminder; data: Data }) {
  const ui = useUI();
  const s = reminderState(r, data);
  return <li className="flex items-center gap-3 border-b border-line py-2.5 last:border-0" data-testid="reminder-row">
    <LuWrench className="shrink-0 text-muted" />
    <div className="min-w-0 flex-1">
      <div className="text-sm">{catName(data, r.typeId)} <span className="text-muted">· {s.v?.name}</span></div>
      <div className="text-xs text-muted">{s.text}</div>
    </div>
    {s.tone !== 'plain' && <Badge tone={s.tone}>{s.tone === 'bad' ? 'Overdue' : 'Soon'}</Badge>}
    <Button className="!min-h-9 !text-xs" onClick={() => ui.open({ kind: 'log', reminderId: r.id })}>Done</Button>
    <IconButton label="Edit reminder" onClick={() => ui.open({ kind: 'reminder', id: r.id })}><LuPencil /></IconButton>
  </li>;
}
