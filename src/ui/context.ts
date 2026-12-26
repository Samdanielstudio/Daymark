/** Shared UI actions available to every screen. */
import { createContext, useContext } from 'react';

export type Dialog =
  | { kind: 'add' }
  | { kind: 'series'; type: 'task' | 'bill' | 'sub'; id?: string; prefill?: Record<string, unknown> }
  | { kind: 'item'; id: string; item?: any }
  | { kind: 'pay'; item: any }
  | { kind: 'tx'; type: 'income' | 'expense'; id?: string }
  | { kind: 'vehicle'; id?: string }
  | { kind: 'log'; vehicleId?: string; id?: string; reminderId?: string }
  | { kind: 'reminder'; vehicleId?: string; id?: string }
  | { kind: 'category'; categoryKind: string; id?: string }
  | { kind: 'activity'; categoryId?: string; id?: string }
  | { kind: 'odometer'; vehicleId?: string; id?: string }
  | { kind: 'puc'; vehicleId?: string; id?: string }
  | { kind: 'debt'; id?: string }
  | { kind: 'repayment'; debtId?: string; id?: string }
  | { kind: 'profile' };

export interface Confirm { title: string; body: string; actions: { label: string; danger?: boolean; run: () => void }[]; typed?: string }

export interface UI {
  month: string; setMonth: (m: string) => void; go: (route: string) => void;
  open: (d: Dialog) => void; confirm: (c: Confirm) => void; toast: (text: string) => void;
}
export const UIContext = createContext(null as unknown as UI);
export const useUI = (): UI => useContext(UIContext);
export const ask = (ui: UI, title: string, body: string, run: () => void, label = 'Delete') =>
  ui.confirm({ title, body, actions: [{ label, danger: true, run }] });
