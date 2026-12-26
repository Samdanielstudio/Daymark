/** One month of records as a spreadsheet. */
import { fmtMonth, monthOf } from './dates';
import { itemsInMonth, monthStats } from './engine';
import { getSettings } from './settings';
import type { Data, Month } from './types';
import { workbook, type Cell, type Sheet } from './xlsx';

export function monthWorkbook(data: Data, month: Month) {
  const name = (id: string) => data.categories.find(c => c.id === id)?.name ?? '';
  const vehicle = (id: string) => data.vehicles.find(v => v.id === id)?.name ?? '';
  const items = itemsInMonth(data, month).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  const s = monthStats(data, month);
  const currency = getSettings().currency;
  const money = (n: number): Cell => ({ money: n });
  const state = (status: string, done: string) => status === 'done' ? done : status === 'skipped' ? 'Skipped' : 'Pending';
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

  const sheets: Sheet[] = [
    { name: 'Summary', widths: [28, 18], rows: [
      [fmtMonth(month), currency], ['Tasks planned', s.total], ['Tasks completed', s.done], ['Tasks not completed', s.pending],
      ['Completion % (of tasks due)', s.rate ?? ''], ['Income', money(s.income)], ['Expenses', money(s.expenses)], ['Balance', money(s.income - s.expenses)],
      ['Bills paid', money(s.bills)], ['Subscriptions paid', money(s.subs)], ['Vehicle costs', money(s.vehicle)],
    ] },
    { name: 'Tasks', widths: [13, 30, 18, 14, 10, 12, 16, 40], rows: [
      ['Date', 'Task', 'Category', 'Type', 'Priority', 'Status', 'Completed on', 'Notes'],
      ...items.filter(i => i.kind === 'task').map((i): Cell[] => [{ date: i.date }, i.title, name(i.categoryId), name(i.typeId), cap(i.priority),
        state(i.status, 'Completed'), { date: i.doneAt ? new Date(i.doneAt).toLocaleDateString('en-CA') : '' }, [i.description, i.notes].filter(Boolean).join(' | ')]),
    ] },
    { name: 'Money', widths: [13, 10, 20, 32, 14, 16], rows: [
      ['Date', 'Type', 'Category', 'Note', 'Amount', 'Method'],
      ...data.tx.filter(t => monthOf(t.date) === month).sort((a, b) => a.date.localeCompare(b.date))
        .map((t): Cell[] => [{ date: t.date }, cap(t.type), name(t.categoryId), t.note, money(t.amount), t.method]),
    ] },
    ...(['bill', 'sub'] as const).map((kind): Sheet => ({ name: kind === 'bill' ? 'Bills' : 'Subscriptions', widths: [13, 28, 20, 14, 12, 13, 14, 16], rows: [
      ['Due date', 'Name', kind === 'bill' ? 'Category' : 'Provider', 'Amount due', 'Status', 'Paid on', 'Amount paid', 'Method'],
      ...items.filter(i => i.kind === kind).map((i): Cell[] => [{ date: i.date }, i.title, kind === 'bill' ? name(i.categoryId) : i.provider, money(i.amount),
        state(i.status, 'Paid'), { date: i.paidOn ?? '' }, i.status === 'done' ? money(i.paidAmount ?? i.amount) : '', i.method]),
    ] })),
    { name: 'Vehicles', widths: [13, 20, 20, 14, 14, 10, 22, 36], rows: [
      ['Date', 'Vehicle', 'Type', 'Odometer (km)', 'Cost', 'Litres', 'Garage or vendor', 'Notes'],
      ...data.logs.filter(l => monthOf(l.date) === month).sort((a, b) => a.date.localeCompare(b.date))
        .map((l): Cell[] => [{ date: l.date }, vehicle(l.vehicleId), name(l.typeId), l.odometer || '', money(l.cost), l.litres || '', l.vendor, l.notes]),
    ] },
  ];
  return workbook(sheets);
}
