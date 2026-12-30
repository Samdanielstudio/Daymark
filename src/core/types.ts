export const SCHEMA_VERSION = 3;
export type ID = string;
export type ISODate = string; // YYYY-MM-DD, local calendar date
export type Month = string;   // YYYY-MM

export type CategoryKind = 'task' | 'type' | 'expense' | 'income' | 'service';
export type TaskGroup = 'household' | 'personal';
export interface Category { id: ID; kind: CategoryKind; name: string; order: number; archived?: boolean; group?: TaskGroup }
export interface Activity { id: ID; categoryId: ID; name: string }

export type Freq = 'none' | 'daily' | 'weekly' | 'multi_weekly' | 'monthly' | 'multi_monthly' | 'quarterly' | 'yearly' | 'custom';
export type Unit = 'day' | 'week' | 'month' | 'year';
export interface Recurrence {
  freq: Freq; interval?: number; unit?: Unit; weekdays?: number[]; until?: ISODate;
  /** Repetitions per week (2-6) or per month for multi_weekly / multi_monthly. */
  count?: number;
  /** Specific days of the month (1-31) for multi_monthly. */
  monthDays?: number[];
}

export type Priority = 'low' | 'medium' | 'high';
export type Kind = 'task' | 'bill' | 'sub';
export type SubStatus = 'active' | 'paused' | 'cancelled';

/** Fields copied onto every occurrence, so history never changes when a series is edited. */
export interface Details {
  title: string; description: string; categoryId: ID; typeId: ID; priority: Priority; notes: string;
  amount: number; provider: string; method: string;
  remind: boolean; remindDays: number; remindTime: string;
  preferredTime?: string; durationMinutes?: number; assignedTo?: string;
}
export interface Series extends Details {
  id: ID; kind: Kind; rec: Recurrence; start: ISODate;
  from: ISODate; // occurrences before this are never (re)generated
  status: SubStatus; createdAt: string;
}
export interface Item extends Details {
  id: ID; seriesId: ID; kind: Kind; date: ISODate; rec: Freq;
  status: 'pending' | 'done' | 'skipped' | 'deleted';
  doneAt?: string; paidOn?: ISODate; paidAmount?: number; custom?: boolean;
}
export interface Tx {
  id: ID; type: 'income' | 'expense'; amount: number; date: ISODate; categoryId: ID; note: string; method: string;
  source?: 'bill' | 'sub' | 'vehicle'; sourceId?: ID;
}
export interface Vehicle {
  id: ID; name: string; reg: string; manufacturer?: string; model?: string; type: string;
  purchaseDate: ISODate; odometer: number; notes: string;
  profileId?: string;
  variant?: string;
  modelYear?: string;
  variantConfirmed?: boolean;
  brakeVariant?: string;
  lastServiceDate?: ISODate;
  lastServiceOdometer?: number;
}
export interface ServiceEvent {
  id: ID;
  vehicleId: ID;
  date: ISODate;
  odometer: number;
  serviceCenter: string;
  generalServiceCompleted: boolean;
  serviceMilestoneId?: string;
  serviceMilestoneLabel?: string;
  /** Exact backend component IDs confirmed as serviced/replaced/inspected during this event. */
  completedComponents: string[];
  /** Explicit action performed per componentId (e.g. 'replace', 'inspect', 'clean-lubricate'). */
  componentActions?: Record<string, string>;
  otherWork: string;
  cost: number;
  notes: string;
}
export interface ComponentHistoryEntry {
  date: ISODate;
  odometer: number;
  action: string;
  eventId?: ID;
  cost?: number;
  notes?: string;
}
export interface ComponentRecord {
  /** Deterministic key: `${vehicleId}::${componentId}` */
  id: ID;
  vehicleId: ID;
  componentId: string;
  lastOdometer: number | null;
  lastDate: ISODate;
  deferredUntilDate?: ISODate;
  deferredUntilKm?: number | null;
  history: ComponentHistoryEntry[];
}
export interface Log {
  id: ID; vehicleId: ID; typeId: ID; date: ISODate; odometer: number; cost: number; litres: number;
  vendor: string; description?: string; notes: string;
}
export interface Reminder {
  id: ID; vehicleId: ID; typeId: ID; dueDate: ISODate; dueKm: number; everyDays?: number; everyMonths: number; everyKm: number; notes: string;
  status: 'open' | 'done'; doneAt?: ISODate; logId?: ID; prevId?: ID;
}
export interface OdometerEntry {
  id: ID; vehicleId: ID; date: ISODate; odometer: number; notes: string;
}
export interface PucCert {
  id: ID; vehicleId: ID; certNumber: string; issueDate: ISODate; expiryDate: ISODate;
  fileName?: string; fileData?: string; notes: string;
}
export type DebtCategory = 'personal' | 'bank' | 'family' | 'other';
export type InterestType = 'interest-bearing' | 'interest-free';
export interface Debt {
  id: ID; name: string; lender: string; originalAmount: number; currentBalance: number;
  interestRate: number; interestType: InterestType; category: DebtCategory;
  borrowingDate: ISODate; startDate: ISODate; monthlyAmount: number;
  nextDueDate: ISODate; notes: string; status: 'active' | 'paid';
}
export interface Repayment {
  id: ID; debtId: ID; date: ISODate; amount: number; principal: number; interest: number;
  method: string; notes: string;
}
export interface Data {
  categories: Category[]; activities: Activity[]; series: Series[]; items: Item[]; tx: Tx[];
  vehicles: Vehicle[]; logs: Log[]; reminders: Reminder[];
  odometerLogs: OdometerEntry[]; pucCerts: PucCert[]; debts: Debt[]; repayments: Repayment[];
  serviceEvents: ServiceEvent[]; componentRecords: ComponentRecord[];
}
export type Table = keyof Data;
export const TABLES: Table[] = [
  'categories', 'activities', 'series', 'items', 'tx', 'vehicles', 'logs', 'reminders',
  'odometerLogs', 'pucCerts', 'debts', 'repayments', 'serviceEvents', 'componentRecords',
];
export const emptyData = (): Data => ({
  categories: [], activities: [], series: [], items: [], tx: [],
  vehicles: [], logs: [], reminders: [],
  odometerLogs: [], pucCerts: [], debts: [], repayments: [],
  serviceEvents: [], componentRecords: [],
});
