import { useState } from 'react';
import { LuArrowLeft, LuCheck, LuLandmark, LuPencil, LuPlus } from 'react-icons/lu';
import { diffDays, fmtDate, today } from '../core/dates';
import { money, useSettings } from '../core/settings';
import { useStore } from '../core/store';
import type { Debt } from '../core/types';
import { useUI } from '../ui/context';
import { Badge, Bar, Button, Card, Empty, Ring, Stat } from '../ui/kit';

const CAT_LABEL: Record<Debt['category'], string> = {
  personal: 'Personal loan',
  bank: 'Bank loan',
  family: 'Friends & family',
  other: 'Other debt',
};

export function Debts() {
  const { data } = useStore();
  useSettings();
  const ui = useUI();
  const [selectedId, setSelectedId] = useState('');
  const t = today();

  const debts = data.debts;
  const activeDebts = debts.filter(d => d.status === 'active');
  const selected = debts.find(d => d.id === selectedId);

  if (selected) {
    const reps = data.repayments.filter(r => r.debtId === selected.id).sort((a, b) => b.date.localeCompare(a.date));
    const totalRepaid = reps.reduce((s, r) => s + r.amount, 0);
    const totalPrincipal = reps.reduce((s, r) => s + (selected.interestType === 'interest-free' ? r.amount : r.principal), 0);
    const totalInterest = reps.reduce((s, r) => s + r.interest, 0);
    const pct = selected.originalAmount > 0 ? Math.min(100, Math.round(((selected.originalAmount - selected.currentBalance) / selected.originalAmount) * 100)) : 0;
    const days = selected.nextDueDate ? diffDays(t, selected.nextDueDate) : null;

    return <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="quiet" onClick={() => setSelectedId('')}><LuArrowLeft size={14} />All debts</Button>
        <div className="flex gap-2">
          <Button onClick={() => ui.open({ kind: 'debt', id: selected.id })}><LuPencil size={13} />Edit debt</Button>
          <Button variant="primary" onClick={() => ui.open({ kind: 'repayment', debtId: selected.id })}><LuPlus size={14} />Record repayment</Button>
        </div>
      </div>

      <Card title={`${selected.name} · ${selected.lender}`} action={<Badge tone={selected.status === 'paid' ? 'good' : days !== null && days < 0 ? 'bad' : 'plain'}>
        {selected.status === 'paid' ? 'Paid off' : days !== null && days < 0 ? `Overdue ${-days}d` : CAT_LABEL[selected.category]}
      </Badge>}>
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Original borrowed', money(selected.originalAmount)],
            ['Outstanding balance', money(selected.currentBalance)],
            ['Total repaid', money(totalRepaid)],
            ['Interest rate', selected.interestType === 'interest-free' ? 'Interest-free' : `${selected.interestRate}% p.a.`],
            ['Monthly repayment', money(selected.monthlyAmount)],
            ['Next due date', selected.status === 'paid' ? 'Completed' : fmtDate(selected.nextDueDate)],
          ].map(([l, v]) => <div key={l}>
            <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{l}</dt>
            <dd className="mt-0.5 font-mono text-xs text-fg">{v}</dd>
          </div>)}
        </dl>
        {selected.notes && <p className="mt-3 border-t border-line pt-2 text-xs text-muted">{selected.notes}</p>}
      </Card>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        <Card title="Repayment progress" className="flex flex-col items-center justify-center">
          <Ring value={selected.originalAmount - selected.currentBalance} max={selected.originalAmount || 1} center={`${pct}%`} label="Paid off" />
        </Card>
        <Card title="Principal vs interest breakdown" className="md:col-span-2">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Principal paid</div>
              <div className="mt-1 font-mono text-2xl font-medium tabular-nums">{money(totalPrincipal)}</div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Interest paid</div>
              <div className="mt-1 font-mono text-2xl font-medium tabular-nums text-warn">{money(totalInterest)}</div>
            </div>
          </div>
          <div className="mt-4">
            <div className="mb-1 flex justify-between font-mono text-[10px] text-muted">
              <span>PRINCIPAL SHARE</span>
              <span>{totalRepaid > 0 ? Math.round((totalPrincipal / totalRepaid) * 100) : 0}%</span>
            </div>
            <Bar value={totalPrincipal} max={totalRepaid || 1} />
          </div>
        </Card>
      </div>

      <Card title="Repayment history" action={<Button variant="quiet" onClick={() => ui.open({ kind: 'repayment', debtId: selected.id })}><LuPlus size={13} />Add</Button>}>
        {reps.length ? <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{reps.map(r => (
          <article key={r.id} className="flex min-w-0 flex-col justify-between rounded-[2px] border border-line bg-bg/60 p-4 transition-colors hover:border-muted/60">
            <button type="button" className="w-full text-left" onClick={() => ui.open({ kind: 'repayment', id: r.id })}>
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xl font-medium tabular-nums text-fg">{money(r.amount)}</span>
                <Badge tone="good">Paid</Badge>
              </div>
              <div className="mt-2 font-mono text-[11px] text-muted">{fmtDate(r.date)}{r.method ? ` · ${r.method}` : ''}</div>
              <div className="mt-2 border-t border-line pt-2 font-mono text-[10px] text-muted">
                Principal {money(r.principal)}{r.interest > 0 ? ` · Interest ${money(r.interest)}` : ''}
              </div>
              {r.notes && <p className="mt-1 truncate text-xs text-muted">{r.notes}</p>}
            </button>
          </article>
        ))}</div>
          : <Empty action={<Button onClick={() => ui.open({ kind: 'repayment', debtId: selected.id })}>Record first repayment</Button>}>No repayments recorded yet.</Empty>}
      </Card>
    </div>;
  }

  const totalOriginal = debts.reduce((s, d) => s + d.originalAmount, 0);
  const totalOutstanding = debts.reduce((s, d) => s + d.currentBalance, 0);
  const totalRepaid = data.repayments.reduce((s, r) => s + r.amount, 0);
  const totalInterestPaid = data.repayments.reduce((s, r) => s + r.interest, 0);
  const upcomingDebts = [...activeDebts].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  const nextDebt = upcomingDebts[0];
  const overallPct = totalOriginal > 0 ? Math.min(100, Math.round(((totalOriginal - totalOutstanding) / totalOriginal) * 100)) : 0;

  if (!debts.length) {
    return <Card title="Debt & loan management">
      <Empty action={<Button variant="primary" onClick={() => ui.open({ kind: 'debt' })}><LuPlus />Register debt</Button>}>
        Track personal loans, bank loans, or family debts with automatic balance updates, principal/interest breakdowns, and monthly repayment reminders.
      </Empty>
    </Card>;
  }

  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="font-mono text-xs uppercase tracking-[0.12em] text-muted">{activeDebts.length} active · {debts.length - activeDebts.length} paid off</div>
      <div className="flex gap-2">
        <Button onClick={() => ui.open({ kind: 'repayment' })}><LuCheck size={14} />Record repayment</Button>
        <Button variant="primary" onClick={() => ui.open({ kind: 'debt' })}><LuPlus size={14} />Register debt</Button>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <Stat variant="accent" label="Outstanding debt" value={money(totalOutstanding)} denom={money(totalOriginal)} />
      <Stat label="Total repaid" value={money(totalRepaid)} hint={`Interest paid: ${money(totalInterestPaid)}`} />
      <Stat label="Upcoming payment" value={nextDebt ? money(nextDebt.monthlyAmount) : '–'} hint={nextDebt ? `${nextDebt.name} · ${fmtDate(nextDebt.nextDueDate)}` : 'No active dues'} />
      <Card title="Overall progress" className="flex flex-col justify-between">
        <div className="font-mono text-3xl font-medium tabular-nums">{overallPct}%</div>
        <div className="mt-3"><Bar value={totalOriginal - totalOutstanding} max={totalOriginal || 1} /></div>
      </Card>
    </div>

    <Card title="All debts & loans">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{debts.map(d => {
        const pct = d.originalAmount > 0 ? Math.min(100, Math.round(((d.originalAmount - d.currentBalance) / d.originalAmount) * 100)) : 0;
        const days = d.nextDueDate ? diffDays(t, d.nextDueDate) : null;
        const late = d.status === 'active' && days !== null && days < 0;
        return <article key={d.id} className={`flex min-w-0 flex-col justify-between rounded-[2px] border p-4 transition-colors ${late ? 'border-bad/50 bg-surface' : 'border-line bg-bg/60 hover:border-muted/60'}`}>
          <div className="flex items-start justify-between gap-2">
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelectedId(d.id)}>
              <div className="flex items-center gap-2">
                <LuLandmark size={14} className="shrink-0 text-accent-strong" />
                <span className="truncate text-sm font-medium text-fg">{d.name}</span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-wider text-muted">
                {d.lender} · {d.interestType === 'interest-free' ? '0%' : `${d.interestRate}% p.a.`}
              </div>
            </button>
            <Badge tone={d.status === 'paid' ? 'good' : late ? 'bad' : 'plain'}>
              {d.status === 'paid' ? 'Paid off' : late ? `Overdue ${-days!}d` : CAT_LABEL[d.category]}
            </Badge>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-line pt-3">
            <span className="font-mono text-xl font-medium tabular-nums text-fg">{money(d.currentBalance)}</span>
            <span className="font-mono text-[10px] text-muted">of {money(d.originalAmount)}</span>
          </div>
          <div className="mt-2.5">
            <div className="mb-1 flex justify-between font-mono text-[10px] text-muted">
              <span>{pct}% repaid</span>
              <span>{d.status === 'paid' ? 'Completed' : `Due ${fmtDate(d.nextDueDate)}`}</span>
            </div>
            <Bar value={d.originalAmount - d.currentBalance} max={d.originalAmount || 1} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <Button variant="quiet" className="!min-h-8 !text-[10px]" onClick={() => setSelectedId(d.id)}>Details</Button>
            {d.status === 'active' && <Button variant="primary" className="!min-h-8 !text-[10px]" onClick={() => ui.open({ kind: 'repayment', debtId: d.id })}>Pay {money(d.monthlyAmount)}</Button>}
          </div>
        </article>;
      })}</div>
    </Card>
  </div>;
}
