import { useState } from 'react';
import { LuDownload } from 'react-icons/lu';
import { monthWorkbook } from '../core/excel';
import { saveFile } from '../core/platform';
import { fmtMonth, monthOf, shiftMonth, today } from '../core/dates';
import { monthStats } from '../core/engine';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { Button, Card, cx } from '../ui/kit';

export function Archive() {
  const { data } = useStore();
  useSettings();
  const ui = useUI();
  const now = monthOf(today());
  const recorded = new Set<string>([now]);
  data.items.forEach(i => i.status !== 'deleted' && i.date <= today() && recorded.add(monthOf(i.date)));
  data.tx.forEach(t => recorded.add(monthOf(t.date)));
  data.logs.forEach(l => recorded.add(monthOf(l.date)));
  const months = [...recorded].sort().reverse();
  const [a, setA] = useState(ui.month);
  const [b, setB] = useState(shiftMonth(ui.month, -1));
  const choices = [...new Set([...months, a, b])].sort().reverse();
  const stats = new Map(months.map(m => [m, monthStats(data, m)]));
  const last = Array.from({ length: 12 }, (_, i) => shiftMonth(ui.month, i - 11)).map(m => ({ m, s: monthStats(data, m) }));
  const maxSpend = Math.max(1, ...last.map(x => x.s.expenses));
  const sa = monthStats(data, a), sb = monthStats(data, b);
  const rows: [string, number | null, number | null, (n: number) => string][] = [
    ['Tasks completed', sa.done, sb.done, String], ['Tasks planned', sa.total, sb.total, String], ['Completion', sa.rate, sb.rate, n => n + '%'],
    ['Income', sa.income, sb.income, money], ['Expenses', sa.expenses, sb.expenses, money], ['Bills paid', sa.bills, sb.bills, money],
    ['Subscriptions paid', sa.subs, sb.subs, money], ['Vehicle costs', sa.vehicle, sb.vehicle, money], ['Vehicle records', sa.services, sb.services, String],
  ];
  const excel = async (m: string) => {
    const r = await saveFile(`daymark-${m}.xlsx`, monthWorkbook(data, m), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (r === 'saved') ui.toast(`${fmtMonth(m)} saved as Excel`);
    else if (r === 'unavailable') ui.toast('Saving files is not available in this view');
  };
  const show = (v: number | null, f: (n: number) => string) => v === null ? '–' : f(v);
  const select = 'w-full min-w-0 rounded-lg border border-line bg-bg px-2 min-h-10 text-sm';
  const Chart = ({ title, value, max, label }: any) => <Card title={title}>
    <div className="flex h-36 items-end gap-1 sm:gap-2">{last.map(({ m, s }) => <button type="button" key={m} onClick={() => ui.setMonth(m)} title={`${fmtMonth(m)}: ${label(s)}`} aria-label={`${fmtMonth(m)}: ${label(s)}`}
      className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1">
      <span className={cx('block w-full rounded-t', m === ui.month ? 'bg-accent' : 'bg-muted/35')} style={{ height: `${Math.max(1, (value(s) / max) * 82)}%` }} />
      <span className="truncate text-center text-[10px] text-muted">{fmtMonth(m, true).slice(0, 3)}</span></button>)}</div>
  </Card>;

  return <div className="flex flex-col gap-4">
    <Card title="Export to Excel">
      <p className="mb-3 text-sm text-muted">Summary, tasks, money, bills, subscriptions and vehicle records for {fmtMonth(ui.month)}. Use the month selector to pick another month.</p>
      <Button variant="primary" onClick={() => excel(ui.month)}><LuDownload />Download {fmtMonth(ui.month)}</Button>
    </Card>
    <div className="grid gap-4 lg:grid-cols-2">
      <Chart title="Spending, last 12 months" value={(s: any) => s.expenses} max={maxSpend} label={(s: any) => money(s.expenses)} />
      <Chart title="Task completion, last 12 months" value={(s: any) => s.rate || 0} max={100} label={(s: any) => s.rate === null ? 'no tasks' : s.rate + '%'} />
    </div>
    <Card title="Compare two months">
      <table className="w-full table-fixed text-sm">
        <thead><tr><th className="w-[34%]" />{[[a, setA], [b, setB]].map(([v, set]: any, i) => <th key={i} className="p-1 font-normal">
          <select aria-label={i ? 'Second month' : 'First month'} className={select} value={v} onChange={(e: any) => set(e.target.value)}>{choices.map(m => <option key={m} value={m}>{fmtMonth(m, true)}</option>)}</select></th>)}</tr></thead>
        <tbody>{rows.map(([label, x, y, f]) => <tr key={label} className="border-t border-line">
          <th scope="row" className="py-2 text-left font-normal text-muted">{label}</th>
          <td className="py-2 text-right tabular-nums">{show(x, f)}</td><td className="py-2 text-right tabular-nums">{show(y, f)}</td></tr>)}</tbody>
      </table>
    </Card>
    <Card title="Monthly archive">
      <ul>{months.map(m => { const s = stats.get(m)!; return <li key={m} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-3 last:border-0" data-testid="archive-row">
        <div className="min-w-32 flex-1"><div className="text-sm font-medium">{fmtMonth(m)}</div>
          <div className="text-xs text-muted">{s.done}/{s.total} tasks{s.rate !== null && ` · ${s.rate}%`} · {s.billsPaid} bills paid · {s.services} vehicle records</div></div>
        <span className="text-sm tabular-nums">{money(s.expenses)} <span className="text-muted">spent</span></span>
        <Button className="!min-h-9 !text-xs" onClick={() => { ui.setMonth(m); ui.go('home'); }}>Open</Button>
        <Button className="!min-h-9 !text-xs" aria-label={`Excel for ${fmtMonth(m)}`} onClick={() => excel(m)}><LuDownload />Excel</Button></li>; })}</ul>
    </Card>
  </div>;
}
