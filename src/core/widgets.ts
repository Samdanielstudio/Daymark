/**
 * Widget catalogue, layout types, and persistence helpers for the customisable Dashboard.
 * Widgets always read live data from the existing Daymark store — zero duplicate databases.
 */
import { scheduleCloudPush } from './cloud';
import { getSettings, setSettings } from './settings';
import { getData } from './store';

export type WidgetSize = 'small' | 'medium' | 'large' | 'full';
export type WidgetCategory = 'Daily' | 'Vehicles' | 'Finance' | 'Subscriptions' | 'Reminders' | 'Archive';
export type WidgetTier = 'essential' | 'useful' | 'optional';

export type WidgetType =
  | 'greeting'
  | 'vehicle-alerts'
  | 'all-tasks'
  | 'monthly-balance'
  | 'reminders-7d'
  | 'subscriptions'
  | 'monthly-archive'
  | 'completion-progress'
  | 'overdue-tasks'
  | 'upcoming-7d'
  | 'quick-add'
  | 'recently-completed'
  | 'vehicle-overview'
  | 'vehicle-service'
  | 'monthly-income'
  | 'monthly-expenses'
  | 'upcoming-bills'
  | 'spending-summary'
  | 'sub-monthly-cost'
  | 'reminders-today'
  | 'debt-summary';

export interface WidgetConfig {
  vehicleId?: string;
  categoryId?: string;
}

export interface WidgetInstance {
  id: string;
  type: WidgetType;
  title?: string;
  size: WidgetSize;
  hidden?: boolean;
  config?: WidgetConfig;
}

export interface WidgetMeta {
  type: WidgetType;
  name: string;
  description: string;
  category: WidgetCategory;
  tier: WidgetTier;
  defaultSize: WidgetSize;
  allowMultiple?: boolean;
  supportsVehicle?: boolean;
}

export const SIZE_LABEL: Record<WidgetSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  full: 'Full Width',
};

export const SIZE_SPAN: Record<WidgetSize, string> = {
  small: 'md:col-span-6 lg:col-span-3',
  medium: 'md:col-span-6 lg:col-span-6',
  large: 'md:col-span-12 lg:col-span-9',
  full: 'md:col-span-12 lg:col-span-12',
};

export const WIDGET_CATALOGUE: WidgetMeta[] = [
  // Default / Essential
  { type: 'greeting', name: 'Daily Greeting & Quote', description: 'Today’s full date and a changing daily motivational quote.', category: 'Daily', tier: 'essential', defaultSize: 'full' },
  { type: 'vehicle-alerts', name: 'Important Vehicle Maintenance Alerts', description: 'Shows only important upcoming, due, or overdue maintenance. Hidden when clear.', category: 'Vehicles', tier: 'essential', defaultSize: 'full' },
  { type: 'all-tasks', name: 'All Tasks Today', description: 'Today’s task checklist with progress bar, totals, and overdue items.', category: 'Daily', tier: 'essential', defaultSize: 'full' },
  { type: 'monthly-balance', name: 'Monthly Balance', description: 'Current month’s net balance, income/expense totals, and 5-month chart.', category: 'Finance', tier: 'essential', defaultSize: 'full' },
  { type: 'reminders-7d', name: 'Next 7 Days Reminders', description: 'Reminders due today or in the next 6 days only.', category: 'Reminders', tier: 'essential', defaultSize: 'medium' },
  { type: 'subscriptions', name: 'Subscriptions', description: 'Upcoming subscription renewals for this month.', category: 'Subscriptions', tier: 'essential', defaultSize: 'medium' },
  { type: 'monthly-archive', name: 'Monthly Archive', description: 'Quick shortcut to export monthly .XLSX reports.', category: 'Archive', tier: 'essential', defaultSize: 'full' },

  // Daily Overview
  { type: 'completion-progress', name: 'Daily Completion Progress', description: 'Compact progress ring showing today’s completion percentage.', category: 'Daily', tier: 'useful', defaultSize: 'small' },
  { type: 'overdue-tasks', name: 'Overdue Tasks', description: 'Focused list of incomplete tasks past their due date.', category: 'Daily', tier: 'useful', defaultSize: 'medium' },
  { type: 'upcoming-7d', name: 'Upcoming Activities (7 Days)', description: 'Preview of tasks scheduled over the next 7 days.', category: 'Daily', tier: 'useful', defaultSize: 'medium' },
  { type: 'quick-add', name: 'Quick Add Actions', description: 'One-tap buttons to add a task, expense, or reminder.', category: 'Daily', tier: 'optional', defaultSize: 'small' },
  { type: 'recently-completed', name: 'Recently Completed Tasks', description: 'Latest tasks you checked off.', category: 'Daily', tier: 'optional', defaultSize: 'medium' },

  // Vehicles
  { type: 'vehicle-overview', name: 'Vehicle Status Overview', description: 'Odometer, health status, and next service for one or all vehicles.', category: 'Vehicles', tier: 'useful', defaultSize: 'medium', allowMultiple: true, supportsVehicle: true },
  { type: 'vehicle-service', name: 'Upcoming Vehicle Service', description: 'Next scheduled service milestone and progress bar.', category: 'Vehicles', tier: 'useful', defaultSize: 'small', allowMultiple: true, supportsVehicle: true },

  // Finance & Debts
  { type: 'monthly-income', name: 'Monthly Income', description: 'Total income recorded in the selected month.', category: 'Finance', tier: 'optional', defaultSize: 'small' },
  { type: 'monthly-expenses', name: 'Monthly Expenses', description: 'Total spending recorded in the selected month.', category: 'Finance', tier: 'optional', defaultSize: 'small' },
  { type: 'upcoming-bills', name: 'Upcoming Bills', description: 'Pending and overdue bills due within 30 days.', category: 'Finance', tier: 'useful', defaultSize: 'medium' },
  { type: 'spending-summary', name: 'Spending Summary', description: 'Top expense categories for the selected month.', category: 'Finance', tier: 'useful', defaultSize: 'medium' },
  { type: 'debt-summary', name: 'Debt & Loan Overview', description: 'Outstanding balance across active debts and next due payment.', category: 'Finance', tier: 'optional', defaultSize: 'small' },

  // Subscriptions & Reminders
  { type: 'sub-monthly-cost', name: 'Monthly Subscription Cost', description: 'Averaged monthly and annual cost of active subscriptions.', category: 'Subscriptions', tier: 'optional', defaultSize: 'small' },
  { type: 'reminders-today', name: 'Today’s Reminders', description: 'Only reminders due today or overdue.', category: 'Reminders', tier: 'optional', defaultSize: 'small' },
];

export const getWidgetMeta = (type: WidgetType): WidgetMeta | undefined =>
  WIDGET_CATALOGUE.find(w => w.type === type);

export const DEFAULT_DASHBOARD_WIDGETS: WidgetInstance[] = [
  { id: 'w-greeting', type: 'greeting', size: 'full' },
  { id: 'w-veh-alerts', type: 'vehicle-alerts', size: 'full' },
  { id: 'w-all-tasks', type: 'all-tasks', size: 'full' },
  { id: 'w-balance', type: 'monthly-balance', size: 'full' },
  { id: 'w-rem-7d', type: 'reminders-7d', size: 'medium' },
  { id: 'w-subs', type: 'subscriptions', size: 'medium' },
  { id: 'w-archive', type: 'monthly-archive', size: 'full' },
];

export function loadDashboardWidgets(): WidgetInstance[] {
  const saved = getSettings().dashboardWidgets;
  if (!Array.isArray(saved) || !saved.length) return DEFAULT_DASHBOARD_WIDGETS.map(w => ({ ...w }));
  const valid = saved.filter(
    (w: any): w is WidgetInstance => w && typeof w.id === 'string' && !!getWidgetMeta(w.type),
  );
  return valid.length ? valid : DEFAULT_DASHBOARD_WIDGETS.map(w => ({ ...w }));
}

export function saveDashboardWidgets(widgets: WidgetInstance[]) {
  setSettings({ dashboardWidgets: widgets });
  scheduleCloudPush(getData);
}

export function createWidgetInstance(type: WidgetType): WidgetInstance {
  const meta = getWidgetMeta(type);
  return {
    id: `w-${type}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    type,
    size: meta?.defaultSize ?? 'medium',
  };
}
