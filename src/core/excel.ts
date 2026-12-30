/** Spreadsheet export for a month or custom date range with selectable sections. */
import { fmtMonth, monthEnd, monthStart } from './dates';
import { itemsBetween } from './engine';
import { getSettings } from './settings';
import type { Data, ISODate, Month } from './types';
import { workbook, type Cell, type Sheet } from './xlsx';

export type ExportSection = 'summary' | 'tasks' | 'money' | 'bills' | 'subs' | 'vehicles';
export const ALL_EXPORT_SECTIONS: ExportSection[] = ['summary', 'tasks', 'money', 'bills', 'subs', 'vehicles'];

export function rangeWorkbook(
  data: Data,
  fromDate: ISODate,
  toDate: ISODate,
  sections: ExportSection[] = ALL_EXPORT_SECTIONS,
  label?: string,
) {
  const name = (id: string) => data.categories.find(c => c.id === id)?.name ?? '';
  const vehicle = (id: string) => data.vehicles.find(v => v.id === id)?.name ?? '';
  const pick = new Set(sections.length ? sections : ALL_EXPORT_SECTIONS);
  const inRange = (d: ISODate) => d >= fromDate && d <= toDate;

  const items = itemsBetween(data, fromDate, toDate).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  const txRows = data.tx.filter(t => inRange(t.date)).sort((a, b) => a.date.localeCompare(b.date));
  const logRows = data.logs.filter(l => inRange(l.date)).sort((a, b) => a.date.localeCompare(b.date));
  const taskItems = items.filter(i => i.kind === 'task' && i.status !== 'skipped');
  const doneTasks = taskItems.filter(i => i.status === 'done').length;
  const income = txRows.filter(t => t.type === 'income').reduce((n, t) => n + t.amount, 0);
  const expenses = txRows.filter(t => t.type === 'expense').reduce((n, t) => n + t.amount, 0);
  const billsPaid = txRows.filter(t => t.source === 'bill').reduce((n, t) => n + t.amount, 0);
  const subsPaid = txRows.filter(t => t.source === 'sub').reduce((n, t) => n + t.amount, 0);
  const vehPaid = txRows.filter(t => t.source === 'vehicle').reduce((n, t) => n + t.amount, 0);

  const currency = getSettings().currency;
  const money = (n: number): Cell => ({ money: n });
  const state = (status: string, done: string) => status === 'done' ? done : status === 'skipped' ? 'Skipped' : 'Pending';
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const title = label || `${fromDate} to ${toDate}`;

  const sheets: Sheet[] = [];
  if (pick.has('summary')) {
    sheets.push({ name: 'Summary', widths: [28, 18], rows: [
      [title, currency], ['Tasks planned', taskItems.length], ['Tasks completed', doneTasks], ['Tasks not completed', taskItems.length - doneTasks],
      ['Completion %', taskItems.length ? Math.round((doneTasks / taskItems.length) * 100) : ''], ['Income', money(income)], ['Expenses', money(expenses)], ['Balance', money(income - expenses)],
      ['Bills paid', money(billsPaid)], ['Subscriptions paid', money(subsPaid)], ['Vehicle costs', money(vehPaid)],
    ] });
  }
  if (pick.has('tasks')) {
    sheets.push({ name: 'Tasks', widths: [13, 30, 18, 14, 10, 12, 16, 40], rows: [
      ['Date', 'Task', 'Category', 'Type', 'Priority', 'Status', 'Completed on', 'Notes'],
      ...items.filter(i => i.kind === 'task').map((i): Cell[] => [{ date: i.date }, i.title, name(i.categoryId), name(i.typeId), cap(i.priority),
        state(i.status, 'Completed'), { date: i.doneAt ? new Date(i.doneAt).toLocaleDateString('en-CA') : '' }, [i.description, i.notes].filter(Boolean).join(' | ')]),
    ] });
  }
  if (pick.has('money')) {
    sheets.push({ name: 'Money', widths: [13, 10, 20, 32, 14, 16], rows: [
      ['Date', 'Type', 'Category', 'Note', 'Amount', 'Method'],
      ...txRows.map((t): Cell[] => [{ date: t.date }, cap(t.type), name(t.categoryId), t.note, money(t.amount), t.method]),
    ] });
  }
  for (const kind of (['bill', 'sub'] as const)) {
    const key: ExportSection = kind === 'bill' ? 'bills' : 'subs';
    if (!pick.has(key)) continue;
    sheets.push({ name: kind === 'bill' ? 'Bills' : 'Subscriptions', widths: [13, 28, 20, 14, 12, 13, 14, 16], rows: [
      ['Due date', 'Name', kind === 'bill' ? 'Category' : 'Provider', 'Amount due', 'Status', 'Paid on', 'Amount paid', 'Method'],
      ...items.filter(i => i.kind === kind).map((i): Cell[] => [{ date: i.date }, i.title, kind === 'bill' ? name(i.categoryId) : i.provider, money(i.amount),
        state(i.status, 'Paid'), { date: i.paidOn ?? '' }, i.status === 'done' ? money(i.paidAmount ?? i.amount) : '', i.method]),
    ] });
  }
  if (pick.has('vehicles')) {
    sheets.push({ name: 'Vehicles', widths: [13, 20, 20, 14, 14, 10, 22, 36], rows: [
      ['Date', 'Vehicle', 'Type', 'Odometer (km)', 'Cost', 'Litres', 'Garage or vendor', 'Notes'],
      ...logRows.map((l): Cell[] => [{ date: l.date }, vehicle(l.vehicleId), name(l.typeId), l.odometer || '', money(l.cost), l.litres || '', l.vendor, l.notes]),
    ] });
  }
  return workbook(sheets);
}

export function monthWorkbook(data: Data, month: Month, sections: ExportSection[] = ALL_EXPORT_SECTIONS) {
  return rangeWorkbook(data, monthStart(month), monthEnd(month), sections, fmtMonth(month));
}
