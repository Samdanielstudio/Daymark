import { useEffect, useState } from 'react';
import { LuPencil, LuPlus } from 'react-icons/lu';
import { fmtDate, fmtMonth, monthOf, today } from '../core/dates';
import { itemsInMonth, monthStats } from '../core/engine';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { catName, repeatLabel } from '../ui/dialogs';
import { Bar, Button, Card, cx, Empty, IconButton, Stat, Tabs } from '../ui/kit';
import { DueRow } from '../ui/rows';
import { Debts } from './Debts';
import { Subscriptions } from './Subscriptions';
import { CategoryList } from './Tasks';

export function Money({ initialTab = 'overview' }: { initialTab?: string }) {
  const { data } = useStore();
  useSettings();
  const ui = useUI();
  const [tab, setTab] = useState(initialTab);
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  const [txFilter, setTxFilter] = useState('all' as 'all' | 'income' | 'expense');
  const s = monthStats(data, ui.month);
  const t = today();
  const tx = data.tx.filter(x => monthOf(x.date) === ui.month).sort((a, b) => b.date.localeCompare(a.date));
  const shownTx = txFilter === 'all' ? tx : tx.filter(x => x.type === txFilter);
  const byCategory = new Map<string, number>();
  tx.filter(x => x.type === 'expense').forEach(x => byCategory.set(x.categoryId, (byCategory.get(x.categoryId) || 0) + x.amount));
  const ranked = [...byCategory].sort((a, b) => b[1] - a[1]);
  const bills = itemsInMonth(data, ui.month).filter(i => i.kind === 'bill').sort((a, b) => a.date.localeCompare(b.date));
  const carried = ui.month === monthOf(t) ? data.items.filter(i => i.kind === 'bill' && i.status === 'pending' && i.date < ui.month) : [];
  const history = data.items.filter(i => i.kind === 'bill' && i.status === 'done').sort((a, b) => (b.paidOn || '').localeCompare(a.paidOn || ''));
  const series = data.series.filter(x => x.kind === 'bill');
  const unpaid = [...carried, ...bills].filter(i => i.status === 'pending').reduce((n, i) => n + i.amount, 0);

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Tabs value={tab} onChange={setTab} options={[
        ['overview', 'Overview'], ['bills', 'Bills'], ['subs', 'Subscriptions'],
        ['debts', 'Debt & loans'], ['history', 'Payment history'], ['categories', 'Categories'],
      ]} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => ui.open({ kind: 'tx', type: 'income' })}><LuPlus />Income</Button>
        <Button variant="primary" onClick={() => ui.open({ kind: 'tx', type: 'expense' })}><LuPlus />Expense</Button>
      </div>
    </div>
    {tab === 'overview' && <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Income" value={money(s.income)} tone="good" /><Stat label="Spent" value={money(s.expenses)} />
        <Stat label="Balance" value={money(s.income - s.expenses)} tone={s.income - s.expenses < 0 ? 'bad' : ''} />
        <Stat label="Bills still to pay" value={money(unpaid)} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-5">
        <Card title={`Transactions · ${fmtMonth(ui.month)}`} className="lg:col-span-3"
          action={<Tabs value={txFilter} onChange={setTxFilter} options={[['all', 'All'], ['income', 'Income'], ['expense', 'Expenses']]} />}>
          {shownTx.length ? <ul>{shownTx.map(x => <li key={x.id} className="border-b border-line last:border-0" data-testid="tx-row">
            <button type="button" className="flex w-full items-center gap-3 rounded-[2px] px-2 -mx-2 py-2.5 text-left transition-colors hover:bg-raised/60" onClick={() => ui.open({ kind: 'tx', type: x.type, id: x.id })}>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm">{x.note || catName(data, x.categoryId)}</span>
                <span className="block text-xs text-muted">{fmtDate(x.date)} · {catName(data, x.categoryId)}{x.method && ` · ${x.method}`}</span></span>
              <span className={cx('font-mono text-sm tabular-nums', x.type === 'income' && 'text-accent-strong')}>{x.type === 'income' ? '+' : '−'}{money(x.amount)}</span>
              <LuPencil size={13} className="shrink-0 text-muted" aria-hidden="true" />
            </button></li>)}</ul> : <Empty>No {txFilter === 'all' ? 'income or expenses' : txFilter === 'income' ? 'income' : 'expenses'} recorded this month.</Empty>}
        </Card>
        <Card title="Spending by category" className="lg:col-span-2">
          {ranked.length ? <ul className="flex flex-col gap-3 pt-1">{ranked.map(([id, v]) => <li key={id}>
            <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate">{catName(data, id)}</span><span className="tabular-nums text-muted">{money(v)}</span></div>
            <Bar value={v} max={ranked[0][1]} /></li>)}</ul> : <Empty>Spending appears here by category.</Empty>}
        </Card>
      </div>
    </>}
    {tab === 'bills' && <>
      {carried.length > 0 && <Card title="Unpaid from earlier months"><ul>{carried.map(i => <DueRow key={i.id} item={i} />)}</ul></Card>}
      <Card title={`Due in ${fmtMonth(ui.month)}`}>{bills.length ? <ul>{bills.map(i => <DueRow key={i.id} item={i} />)}</ul> : <Empty>No bills due this month.</Empty>}</Card>
      <Card title="Your bills" action={<Button variant="quiet" onClick={() => ui.open({ kind: 'series', type: 'bill' })}><LuPlus />New bill</Button>}>
        {series.length ? <ul>{series.map(b => <li key={b.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
          <div className="min-w-0 flex-1"><div className="truncate text-sm">{b.title}</div><div className="text-xs text-muted">{repeatLabel(b.rec)} · {catName(data, b.categoryId)}</div></div>
          <span className="text-sm tabular-nums">{money(b.amount)}</span>
          <IconButton label={`Edit ${b.title}`} onClick={() => ui.open({ kind: 'series', type: 'bill', id: b.id })}><LuPencil /></IconButton></li>)}</ul>
          : <Empty>Add rent, electricity, internet or any other bill.</Empty>}
      </Card>
    </>}
    {tab === 'subs' && <Subscriptions />}
    {tab === 'debts' && <Debts />}
    {tab === 'history' && <Card title="Bill payments, all months">
      {history.length ? <ul>{history.map(i => <DueRow key={i.id} item={i} />)}</ul> : <Empty>Paid bills are kept here.</Empty>}
    </Card>}
    {tab === 'categories' && <><CategoryList kind="expense" title="Expense categories" /><CategoryList kind="income" title="Income categories" /></>}
  </div>;
}
