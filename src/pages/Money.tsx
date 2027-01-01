import { useEffect, useState } from 'react';
import { LuHistory, LuLandmark, LuLayoutGrid, LuPencil, LuPlus, LuReceipt, LuRepeat, LuTag } from 'react-icons/lu';
import { Badge, Bar, Button, Card, cx, Empty, IconButton, Stat, Tabs } from '../ui/kit';
import { diffDays, fmtDate, fmtMonth, monthOf, relDate, today } from '../core/dates';
import * as A from '../core/actions';
import { itemsInMonth, monthStats } from '../core/engine';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import { useUI } from '../ui/context';
import { catName, repeatLabel } from '../ui/dialogs';
import type { Item } from '../core/types';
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
  const availableBalance = data.tx.reduce((n, x) => n + (x.type === 'income' ? x.amount : -x.amount), 0);
  const byCategory = new Map<string, number>();
  tx.filter(x => x.type === 'expense').forEach(x => byCategory.set(x.categoryId, (byCategory.get(x.categoryId) || 0) + x.amount));
  const ranked = [...byCategory].sort((a, b) => b[1] - a[1]);
  const bills = itemsInMonth(data, ui.month).filter(i => i.kind === 'bill').sort((a, b) => a.date.localeCompare(b.date));
  const carried = ui.month === monthOf(t) ? data.items.filter(i => i.kind === 'bill' && i.status === 'pending' && i.date < ui.month) : [];
  const history = data.items.filter(i => i.kind === 'bill' && i.status === 'done').sort((a, b) => (b.paidOn || '').localeCompare(a.paidOn || ''));
  const series = data.series.filter(x => x.kind === 'bill');
  const unpaid = [...carried, ...bills].filter(i => i.status === 'pending').reduce((n, i) => n + i.amount, 0);

  const dueCard = (i: Item & { projected?: boolean }) => {
    const paid = i.status === 'done';
    const days = diffDays(t, i.date);
    const late = !paid && i.status === 'pending' && days < 0;
    return <article key={i.id} data-testid="due-row" className={cx(
      'flex min-w-0 flex-col justify-between rounded-[2px] border p-4 transition-colors',
      late ? 'border-bad/50 bg-surface' : 'border-line bg-bg/60 hover:border-muted/60',
    )}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => ui.open({ kind: 'item', id: i.id, item: i })}>
          <div className="truncate text-sm font-medium text-fg">{i.title}</div>
          <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-wider text-muted">{catName(data, i.categoryId)}{i.method ? ` · ${i.method}` : ''}</div>
        </button>
        <Badge tone={paid ? 'good' : late ? 'bad' : i.status === 'skipped' ? 'plain' : 'warn'}>
          {paid ? 'Paid' : late ? 'Overdue' : i.status === 'skipped' ? 'Skipped' : 'Due'}
        </Badge>
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-line pt-3">
        <span className="font-mono text-xl font-medium tabular-nums text-fg">{money(paid ? i.paidAmount ?? i.amount : i.amount)}</span>
        <span className={cx('font-mono text-[11px]', late ? 'text-bad' : 'text-muted')}>
          {paid ? `Paid ${relDate(i.paidOn || i.date)}` : i.status === 'skipped' ? `Skipped · ${relDate(i.date)}` : relDate(i.date)}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        {paid ? <Button variant="quiet" className="!min-h-8 !text-[10px]" onClick={() => A.setItemStatus(i, 'pending')}>Undo</Button>
          : i.status === 'pending' && <Button variant="primary" className="!min-h-8 !text-[10px]" onClick={() => ui.open({ kind: 'pay', item: i })}>Mark paid</Button>}
      </div>
    </article>;
  };

  const activeSubs = data.series.filter(x => x.kind === 'sub' && x.status === 'active').length;
  const activeDebts = data.debts.filter(d => d.status === 'active');
  const debtTotal = activeDebts.reduce((n, d) => n + d.currentBalance, 0);
  const financeCatCount = data.categories.filter(c => (c.kind === 'expense' || c.kind === 'income') && !c.archived).length;
  const navCards: { id: string; label: string; meta: string; icon: any }[] = [
    { id: 'overview', label: 'Overview', meta: money(s.income - s.expenses), icon: LuLayoutGrid },
    { id: 'recurring', label: 'Recurring', meta: `${bills.filter(i => i.status === 'pending').length + carried.length} due · ${activeSubs} active`, icon: LuRepeat },
    { id: 'debts', label: 'Debt & loans', meta: activeDebts.length ? money(debtTotal) : '0 active', icon: LuLandmark },
    { id: 'history', label: 'Payment history', meta: `${history.length} paid`, icon: LuHistory },
    { id: 'categories', label: 'Categories', meta: `${financeCatCount} items`, icon: LuTag },
  ];

  const isRecurringTab = tab === 'recurring' || tab === 'bills' || tab === 'subs';

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Finance · {fmtMonth(ui.month)}</div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => ui.open({ kind: 'tx', type: 'income' })}><LuPlus />Income</Button>
        <Button variant="primary" onClick={() => ui.open({ kind: 'tx', type: 'expense' })}><LuPlus />Expense</Button>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      {navCards.map(c => {
        const active = c.id === 'recurring' ? isRecurringTab : tab === c.id;
        return <button
          key={c.id}
          type="button"
          aria-pressed={active}
          onClick={() => setTab(c.id)}
          className={cx(
            'flex min-w-0 flex-col justify-between rounded-[2px] border p-3.5 text-left transition-colors',
            active
              ? 'border-accent bg-accent text-ink'
              : 'border-line bg-surface text-fg hover:border-muted/60 hover:bg-raised/60',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <c.icon size={15} className={active ? 'text-ink' : 'text-accent-strong'} />
          </div>
          <div className="mt-3">
            <div className={cx('truncate font-mono text-[10px] font-medium uppercase tracking-[0.12em]', active ? 'text-ink' : 'text-fg')}>{c.label}</div>
            <div className={cx('mt-0.5 truncate font-mono text-[11px] tabular-nums', active ? 'text-ink/85' : 'text-muted')}>{c.meta}</div>
          </div>
        </button>;
      })}
    </div>
    {tab === 'overview' && <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat variant="accent" label="Available balance" value={money(availableBalance)} hint="Carried over, all months" />
        <Stat label="Income" value={money(s.income)} tone="good" hint={fmtMonth(ui.month, true)} />
        <Stat label="Spent" value={money(s.expenses)} hint={fmtMonth(ui.month, true)} />
        <Stat label="Month balance" value={money(s.income - s.expenses)} tone={s.income - s.expenses < 0 ? 'bad' : ''} hint={fmtMonth(ui.month, true)} />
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
    {isRecurringTab && <>
      {carried.length > 0 && <Card title="Unpaid from earlier months"><div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{carried.map(dueCard)}</div></Card>}
      <Card title={`Bills due in ${fmtMonth(ui.month)}`} action={<Button variant="quiet" onClick={() => ui.open({ kind: 'series', type: 'bill' })}><LuPlus />New bill</Button>}>
        {bills.length ? <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{bills.map(dueCard)}</div> : <Empty>No bills due this month.</Empty>}
      </Card>
      <Card title="Your recurring bills" action={<Button variant="quiet" onClick={() => ui.open({ kind: 'series', type: 'bill' })}><LuPlus />New bill</Button>}>
        {series.length ? <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{series.map(b => <article key={b.id} className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-bg/60 p-4 transition-colors hover:border-muted/60">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-fg">{b.title}</div>
              <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-wider text-muted">{repeatLabel(b.rec)} · {catName(data, b.categoryId)}</div>
            </div>
            <IconButton label={`Edit ${b.title}`} className="!size-8" onClick={() => ui.open({ kind: 'series', type: 'bill', id: b.id })}><LuPencil size={14} /></IconButton>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-line pt-3">
            <span className="font-mono text-xl font-medium tabular-nums text-fg">{money(b.amount)}</span>
            {b.method && <span className="font-mono text-[10px] uppercase tracking-wider text-muted">{b.method}</span>}
          </div>
        </article>)}</div>
          : <Empty>Add rent, electricity, internet or any other recurring bill.</Empty>}
      </Card>
      <Subscriptions />
    </>}
    {tab === 'debts' && <Debts />}
    {tab === 'history' && <Card title="Bill payments, all months">
      {history.length ? <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{history.map(dueCard)}</div> : <Empty>Paid bills are kept here.</Empty>}
    </Card>}
    {tab === 'categories' && <><CategoryList kind="expense" title="Expense categories" /><CategoryList kind="income" title="Income categories" /></>}
  </div>;
}
