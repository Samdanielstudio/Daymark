/** Excel-like expense log table with a built-in side-by-side calculator. */
import { useState } from 'react';
import { LuArrowLeft, LuPlus, LuTrash2 } from 'react-icons/lu';
import { money, useSettings } from '../core/settings';
import { useUI } from '../ui/context';
import { Button, Card, cx } from '../ui/kit';

interface LogRow {
  id: string;
  item: string;
  category: string;
  qty: string;
  price: string;
}

const STORAGE_KEY = 'daymark:logcalc';
const loadRows = (): LogRow[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch { /* ignore */ }
  return [{ id: 'r1', item: '', category: '', qty: '1', price: '' }];
};
const saveRows = (rows: LogRow[]) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(rows)); } catch { /* ignore */ }
};
const rowTotal = (r: LogRow) => (Number(r.qty) || 0) * (Number(r.price) || 0);

function evalSimple(expr: string): string {
  const clean = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/[^0-9+\-*/(). ]/g, '');
  if (!clean.trim()) return '0';
  try {
    const res = Function(`"use strict"; return (${clean})`)();
    if (typeof res !== 'number' || !Number.isFinite(res)) return 'Error';
    return String(Number(res.toFixed(4)));
  } catch {
    return 'Error';
  }
}

export function LogCalculator() {
  useSettings();
  const ui = useUI();
  const [rows, setRows] = useState<LogRow[]>(loadRows);
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('0');

  const updateRows = (next: LogRow[]) => {
    setRows(next);
    saveRows(next);
  };
  const addRow = (prefillPrice = '') => {
    updateRows([...rows, { id: `r-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, item: '', category: '', qty: '1', price: prefillPrice }]);
  };
  const patchRow = (id: string, patch: Partial<LogRow>) => {
    updateRows(rows.map(r => r.id === id ? { ...r, ...patch } : r));
  };
  const removeRow = (id: string) => {
    const kept = rows.filter(r => r.id !== id);
    updateRows(kept.length ? kept : [{ id: 'r1', item: '', category: '', qty: '1', price: '' }]);
  };
  const clearAll = () => {
    ui.confirm({
      title: 'Clear log calculator?',
      body: 'Removes all rows in this scratchpad table.',
      actions: [{ label: 'Clear', danger: true, run: () => updateRows([{ id: 'r1', item: '', category: '', qty: '1', price: '' }]) }],
    });
  };

  const grandTotal = rows.reduce((n, r) => n + rowTotal(r), 0);

  const pressKey = (k: string) => {
    if (k === 'C') { setExpr(''); setResult('0'); return; }
    if (k === '⌫') {
      const next = expr.slice(0, -1);
      setExpr(next);
      return;
    }
    if (k === '=') {
      const val = evalSimple(expr);
      setResult(val);
      if (val !== 'Error') setExpr(val);
      return;
    }
    setExpr(e => e + k);
  };

  const sendToLog = () => {
    const val = evalSimple(expr || result);
    if (val === 'Error' || !Number(val)) return ui.toast('Calculate a non-zero value first');
    addRow(val);
    ui.toast(`Added ${val} to log`);
  };

  const keys = [
    'C', '⌫', '÷', '×',
    '7', '8', '9', '−',
    '4', '5', '6', '+',
    '1', '2', '3', '=',
    '0', '.',
  ];
  const cellCls = 'w-full rounded-[2px] border border-transparent bg-transparent px-2 py-1.5 text-sm text-fg outline-none focus:border-accent focus:bg-bg';

  return <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
    {/* Excel-like Expense Log Table */}
    <Card
      title="Log Calculator · Sheet"
      className="lg:col-span-8"
      action={<div className="flex gap-2">
        <Button variant="quiet" className="!min-h-8 !text-[10px]" onClick={clearAll}>Clear</Button>
        <Button variant="primary" className="!min-h-8 !text-[10px]" onClick={() => addRow()}><LuPlus size={12} />Add row</Button>
      </div>}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              <th className="w-8 py-2 pr-2">#</th>
              <th className="py-2 pr-2">Item / Description</th>
              <th className="w-32 py-2 pr-2">Category</th>
              <th className="w-20 py-2 pr-2 text-right">Qty</th>
              <th className="w-28 py-2 pr-2 text-right">Price</th>
              <th className="w-28 py-2 pr-2 text-right">Total</th>
              <th className="w-9 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr key={r.id} className="border-b border-line/60 hover:bg-raised/30">
                <td className="py-1 pr-2 font-mono text-[10px] text-muted">{idx + 1}</td>
                <td className="py-1 pr-2">
                  <input className={cellCls} placeholder="e.g. Groceries" value={r.item} onChange={(e: any) => patchRow(r.id, { item: e.target.value })} />
                </td>
                <td className="py-1 pr-2">
                  <input className={cellCls} placeholder="Optional" value={r.category} onChange={(e: any) => patchRow(r.id, { category: e.target.value })} />
                </td>
                <td className="py-1 pr-2">
                  <input type="number" min={0} step="any" className={cellCls + ' text-right font-mono'} value={r.qty} onChange={(e: any) => patchRow(r.id, { qty: e.target.value })} />
                </td>
                <td className="py-1 pr-2">
                  <input type="number" min={0} step="any" className={cellCls + ' text-right font-mono'} placeholder="0" value={r.price} onChange={(e: any) => patchRow(r.id, { price: e.target.value })} />
                </td>
                <td className="py-1 pr-2 text-right font-mono text-sm tabular-nums text-fg">{money(rowTotal(r))}</td>
                <td className="py-1 text-right">
                  <button type="button" aria-label="Delete row" onClick={() => removeRow(r.id)} className="p-1 text-muted hover:text-bad"><LuTrash2 size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line">
              <td colSpan={5} className="py-3 text-right font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Grand Total</td>
              <td className="py-3 pr-2 text-right font-mono text-lg font-medium tabular-nums text-accent-strong">{money(grandTotal)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>

    {/* Built-in Side-by-Side Calculator */}
    <Card title="Calculator" className="lg:col-span-4">
      <div className="mb-3 rounded-[2px] border border-line bg-bg px-3 py-3 text-right">
        <div className="min-h-5 truncate font-mono text-xs text-muted">{expr || '0'}</div>
        <div className="mt-1 truncate font-mono text-2xl font-medium tabular-nums text-fg">{result}</div>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {keys.map(k => (
          <button
            key={k}
            type="button"
            onClick={() => pressKey(k)}
            className={cx(
              'min-h-11 rounded-[2px] border font-mono text-sm font-medium transition-colors',
              k === '0' && 'col-span-2',
              k === '=' ? 'border-accent bg-accent text-ink hover:bg-accent-strong'
                : ['÷', '×', '−', '+'].includes(k) ? 'border-line bg-raised text-accent-strong hover:bg-line'
                  : k === 'C' ? 'border-line bg-bg text-bad hover:bg-raised'
                    : 'border-line bg-bg text-fg hover:bg-raised',
            )}
          >{k}</button>
        ))}
        <button
          type="button"
          onClick={sendToLog}
          className="col-span-1 flex min-h-11 items-center justify-center rounded-[2px] border border-accent/60 bg-accent/15 text-accent-strong hover:bg-accent/25"
          title="Send calculated value to log"
          aria-label="Send to log"
        ><LuArrowLeft size={16} /></button>
      </div>
      <p className="mt-2 font-mono text-[10px] text-muted">Tap ← to insert the calculated value as a new row.</p>
    </Card>
  </div>;
}
