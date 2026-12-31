/** Multi-sheet Excel-like expense log with a built-in side-by-side calculator. */
import { useState } from 'react';
import { LuArrowLeft, LuDownload, LuPencil, LuPlus, LuTrash2 } from 'react-icons/lu';
import { saveFile } from '../core/platform';
import { money, useSettings } from '../core/settings';
import { workbook, type Cell, type Sheet } from '../core/xlsx';
import { useUI } from '../ui/context';
import { Button, Card, cx } from '../ui/kit';

interface LogRow {
  id: string;
  item: string;
  category: string;
  qty: string;
  price: string;
}

interface LogSheet {
  id: string;
  name: string;
  rows: LogRow[];
}

const SHEETS_KEY = 'daymark:logcalc:sheets';
const LEGACY_KEY = 'daymark:logcalc';
const blankRow = (price = ''): LogRow => ({
  id: `r-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
  item: '', category: '', qty: '1', price,
});

const loadSheets = (): LogSheet[] => {
  try {
    const raw = localStorage.getItem(SHEETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const rows = JSON.parse(legacy);
      if (Array.isArray(rows) && rows.length) return [{ id: 's1', name: 'Sheet 1', rows }];
    }
  } catch { /* ignore */ }
  return [{ id: 's1', name: 'Sheet 1', rows: [blankRow()] }];
};

const saveSheets = (sheets: LogSheet[]) => {
  try { localStorage.setItem(SHEETS_KEY, JSON.stringify(sheets)); } catch { /* ignore */ }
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
  const [sheets, setSheets] = useState<LogSheet[]>(loadSheets);
  const [activeId, setActiveId] = useState<string>(() => loadSheets()[0].id);
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState('');
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('0');

  const active = sheets.find(s => s.id === activeId) ?? sheets[0];
  const rows = active.rows;

  const updateSheets = (next: LogSheet[]) => {
    setSheets(next);
    saveSheets(next);
  };

  const updateActiveRows = (nextRows: LogRow[]) => {
    updateSheets(sheets.map(s => s.id === active.id ? { ...s, rows: nextRows } : s));
  };

  const addSheet = () => {
    const id = `s-${Date.now().toString(36)}`;
    const next: LogSheet = { id, name: `Sheet ${sheets.length + 1}`, rows: [blankRow()] };
    updateSheets([...sheets, next]);
    setActiveId(id);
  };

  const startRename = () => {
    setRenameText(active.name);
    setRenaming(true);
  };

  const commitRename = () => {
    const name = renameText.trim();
    if (name) updateSheets(sheets.map(s => s.id === active.id ? { ...s, name } : s));
    setRenaming(false);
  };

  const deleteActiveSheet = () => {
    if (sheets.length <= 1) return;
    ui.confirm({
      title: `Delete "${active.name}"?`,
      body: 'Removes this sheet and all of its rows. Other sheets are not affected.',
      actions: [{
        label: 'Delete sheet', danger: true, run: () => {
          const kept = sheets.filter(s => s.id !== active.id);
          updateSheets(kept);
          setActiveId(kept[0].id);
        },
      }],
    });
  };

  const addRow = (prefillPrice = '') => updateActiveRows([...rows, blankRow(prefillPrice)]);
  const patchRow = (id: string, patch: Partial<LogRow>) => updateActiveRows(rows.map(r => r.id === id ? { ...r, ...patch } : r));
  const removeRow = (id: string) => {
    const kept = rows.filter(r => r.id !== id);
    updateActiveRows(kept.length ? kept : [blankRow()]);
  };
  const clearSheet = () => {
    ui.confirm({
      title: `Clear "${active.name}"?`,
      body: 'Removes all rows in this sheet.',
      actions: [{ label: 'Clear', danger: true, run: () => updateActiveRows([blankRow()]) }],
    });
  };

  const grandTotal = rows.reduce((n, r) => n + rowTotal(r), 0);

  const pressKey = (k: string) => {
    if (k === 'C') { setExpr(''); setResult('0'); return; }
    if (k === '⌫') { setExpr(expr.slice(0, -1)); return; }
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
    ui.toast(`Added ${val} to ${active.name}`);
  };

  const exportExcel = async () => {
    const xlSheets: Sheet[] = sheets.map(s => {
      const total = s.rows.reduce((n, r) => n + rowTotal(r), 0);
      return {
        name: s.name.slice(0, 31),
        widths: [6, 30, 18, 10, 14, 16],
        rows: [
          ['#', 'Item / Description', 'Category', 'Qty', 'Price', 'Total'],
          ...s.rows.map((r, i): Cell[] => [i + 1, r.item, r.category, Number(r.qty) || 0, { money: Number(r.price) || 0 }, { money: rowTotal(r) }]),
          ['', '', '', '', 'Grand Total', { money: total }],
        ],
      };
    });
    const r = await saveFile('daymark-log-calculator.xlsx', workbook(xlSheets), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (r === 'saved') ui.toast(`Exported ${sheets.length} sheet${sheets.length > 1 ? 's' : ''} as Excel`);
    else if (r === 'unavailable') ui.toast('Saving files is not available in this view');
  };

  const exportWord = async () => {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const sections = sheets.map(s => {
      const total = s.rows.reduce((n, r) => n + rowTotal(r), 0);
      const body = s.rows.map((r, i) =>
        `<tr><td>${i + 1}</td><td>${esc(r.item)}</td><td>${esc(r.category)}</td><td style="text-align:right">${esc(r.qty)}</td><td style="text-align:right">${esc(r.price || '0')}</td><td style="text-align:right">${esc(money(rowTotal(r)))}</td></tr>`,
      ).join('');
      return `<h2>${esc(s.name)}</h2><table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;margin-bottom:18px"><thead><tr><th>#</th><th>Item / Description</th><th>Category</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${body}<tr><td colspan="5" style="text-align:right"><b>Grand Total</b></td><td style="text-align:right"><b>${esc(money(total))}</b></td></tr></tbody></table>`;
    }).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Log Calculator</title></head><body style="font-family:Segoe UI,Arial,sans-serif"><h1>Daymark · Log Calculator</h1>${sections}</body></html>`;
    const r = await saveFile('daymark-log-calculator.doc', html, 'application/msword');
    if (r === 'saved') ui.toast('Exported as Word document');
    else if (r === 'unavailable') ui.toast('Saving files is not available in this view');
  };

  const keys = ['C', '⌫', '÷', '×', '7', '8', '9', '−', '4', '5', '6', '+', '1', '2', '3', '=', '0', '.'];
  const cellCls = 'w-full rounded-[2px] border border-transparent bg-transparent px-2 py-1.5 text-sm text-fg outline-none focus:border-accent focus:bg-bg';

  return <div className="flex flex-col gap-3">
    {/* Sheet Tabs Bar */}
    <div className="flex flex-wrap items-center gap-1.5 rounded-[2px] border border-line bg-surface p-2">
      {sheets.map(s => {
        const isOn = s.id === active.id;
        return <button
          key={s.id}
          type="button"
          onClick={() => { setActiveId(s.id); setRenaming(false); }}
          onDoubleClick={() => { setActiveId(s.id); setRenameText(s.name); setRenaming(true); }}
          title="Double-click to rename"
          className={cx(
            'min-h-8 rounded-[2px] border px-3 font-mono text-[11px] uppercase tracking-wider transition-colors',
            isOn ? 'border-accent bg-accent text-ink' : 'border-line bg-bg text-muted hover:text-fg',
          )}
        >{s.name}</button>;
      })}
      <Button variant="quiet" className="!min-h-8 !px-2.5 !text-[10px]" onClick={addSheet}><LuPlus size={12} />New sheet</Button>
      <div className="ml-auto flex flex-wrap items-center gap-1">
        <Button variant="quiet" className="!min-h-8 !px-2 !text-[10px]" onClick={exportExcel}><LuDownload size={12} />Excel</Button>
        <Button variant="quiet" className="!min-h-8 !px-2 !text-[10px]" onClick={exportWord}><LuDownload size={12} />Word</Button>
        {renaming ? (
          <>
            <input
              autoFocus
              value={renameText}
              onChange={(e: any) => setRenameText(e.target.value)}
              onKeyDown={(e: any) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenaming(false); }}
              className="min-h-8 w-32 rounded-[2px] border border-accent bg-bg px-2 text-xs text-fg outline-none"
            />
            <Button variant="primary" className="!min-h-8 !px-2 !text-[10px]" onClick={commitRename}>Save</Button>
          </>
        ) : (
          <Button variant="quiet" className="!min-h-8 !px-2 !text-[10px]" onClick={startRename} aria-label="Rename sheet"><LuPencil size={12} />Rename</Button>
        )}
        {sheets.length > 1 && (
          <button type="button" aria-label="Delete sheet" onClick={deleteActiveSheet} className="p-1.5 text-muted hover:text-bad"><LuTrash2 size={13} /></button>
        )}
      </div>
    </div>

    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      {/* Excel-like Expense Log Table */}
      <Card
        title={active.name}
        className="lg:col-span-8"
        action={<div className="flex gap-2">
          <Button variant="quiet" className="!min-h-8 !text-[10px]" onClick={clearSheet}>Clear</Button>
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
                <td colSpan={5} className="py-3 text-right font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{active.name} Grand Total</td>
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
        <p className="mt-2 font-mono text-[10px] text-muted">Tap ← to insert the calculated value into {active.name}.</p>
      </Card>
    </div>
  </div>;
}
