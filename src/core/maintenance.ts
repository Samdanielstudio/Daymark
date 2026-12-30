/**
 * Central Vehicle Maintenance Intelligence Engine.
 * Pure calculation module — zero UI imports, zero hardcoded UI logic.
 * Evaluates every vehicle independently against its own manufacturer profile.
 */
import { addDays, addMonths, diffDays, today } from './dates';
import { DEFAULT_MAINT_THRESHOLDS, type MaintThresholds } from './settings';
import type { ComponentHistoryEntry, ComponentRecord, Data, ISODate, ServiceEvent, Vehicle } from './types';
import { canonicalVehicleKey, consolidateVehicleData } from './vehicleConsolidate';
import {
  ACTION_LABELS,
  getProfileById,
  matchVehicleProfile,
  type ComponentCategory,
  type ComponentRule,
  type MaintenanceAction,
  type MaintenanceSectionId,
  type Priority,
  type ServiceMilestone,
  type VehicleProfile,
} from './vehicleDb';

export type Urgency = 'overdue' | 'due' | 'due-soon' | 'upcoming' | 'inspection' | 'good';
export type VehicleHealthStatus = 'Overdue' | 'Due' | 'Upcoming' | 'Good' | 'Verify Variant';
export type ItemStatusLabel = 'Overdue' | 'Due' | 'Due soon' | 'Upcoming' | 'Inspection required' | 'Deferred' | 'Good' | 'Verify interval';

export interface NextServicePrediction {
  milestoneId: string;
  label: string;
  minKm: number | null;
  maxKm: number | null;
  dueKm: number | null;
  dueDate: ISODate;
  remainingKm: number | null;
  remainingDays: number | null;
  triggeredBy: 'km' | 'time' | 'either';
  urgency: Urgency;
  statusLabel: VehicleHealthStatus;
  progress: number; // 0..1
  startKm: number;
  startDate: ISODate;
  notes: string;
}

export interface EvaluatedComponent {
  vehicleId: string;
  manufacturer: string;
  model: string;
  modelYear: string;
  variant: string;
  componentId: string;
  componentName: string;
  componentCategory: ComponentCategory;
  sectionIds: MaintenanceSectionId[];
  action: MaintenanceAction;
  actionLabel: string;
  isReplacement: boolean;
  isRoutineReminder: boolean;
  conditionBased: boolean;
  followsServiceSchedule: boolean;
  intervalKm: number | null;
  intervalMonths: number | null;
  firstMilestone: string;
  lastServiceOdometer: number | null;
  lastServiceDate: ISODate;
  nextDueOdometer: number | null;
  nextDueDate: ISODate;
  remainingKm: number | null;
  remainingDays: number | null;
  drivenBy: 'km' | 'time' | 'condition' | 'routine' | 'manual';
  priority: Priority;
  urgency: Urgency;
  status: ItemStatusLabel;
  deferred: boolean;
  deferredUntilDate?: ISODate;
  deferredUntilKm?: number | null;
  source: string;
  ruleText: string;
  recommendation: string;
  requiresConfirmation: boolean;
  replaceCheckKm?: number | null;
  history: ComponentHistoryEntry[];
  serviceGroup?: ComponentRule['serviceGroup'];
  trackInServiceForm?: boolean;
  /** Deterministic key for alert deduplication per milestone event. */
  alertKey: string;
  /** Sort rank (lower = more urgent). */
  rank: number;
  summaryText: string;
}

export interface TrackedReplacementStatus {
  id: string;
  componentId: string;
  name: string;
  conditionBased: boolean;
  intervalKm: number | null;
  intervalMonths: number | null;
  notes: string;
  lastOdometer: number | null;
  lastDate: ISODate;
  kmSinceLast: number | null;
  nextDueOdometer: number | null;
  nextDueDate: ISODate;
  remainingKm: number | null;
  remainingDays: number | null;
  status: ItemStatusLabel;
  urgency: Urgency;
  history: ComponentHistoryEntry[];
}

export interface VehicleEvaluation {
  vehicle: Vehicle;
  profile: VehicleProfile | null;
  /** True when the vehicle has a profile whose schedule requires explicit variant confirmation before activating. */
  needsVariantConfirmation: boolean;
  /** True when the matched profile has no verified schedule yet (e.g. Jupiter 125). */
  schedulePendingVerification: boolean;
  verificationMessage: string;
  overallStatus: VehicleHealthStatus;
  currentOdometer: number;
  lastService: { date: ISODate; odometer: number; label?: string } | null;
  nextService: NextServicePrediction | null;
  /** All evaluated components from the backend database. */
  components: EvaluatedComponent[];
  /** Strictly relevant items due within forecast window (30–60 days) or approaching km milestone. */
  comingUp: EvaluatedComponent[];
  /** Dashboard compact list (most relevant upcoming/due/overdue items, capped cleanly). */
  dashboardUpcoming: EvaluatedComponent[];
  /** Independent component replacement tracker entries. */
  trackedReplacements: TrackedReplacementStatus[];
  /** Deduplicated actionable alerts for bell/notifications. */
  alerts: EvaluatedComponent[];
  /** Permanent service events for this vehicle, newest first. */
  serviceHistory: ServiceEvent[];
}

export interface OdometerValidation {
  ok: boolean;
  kind: 'ok' | 'backward' | 'suspicious' | 'same' | 'invalid';
  delta: number;
  message: string;
}

export const componentRecordId = (vehicleId: string, componentId: string) => `${vehicleId}::${componentId}`;

export function getThresholds(t?: Partial<MaintThresholds>): MaintThresholds {
  return { ...DEFAULT_MAINT_THRESHOLDS, ...(t || {}) };
}

/** Resolve the exact backend profile for a vehicle. Never silently falls back from Jupiter 125 to 110. */
export function resolveProfile(v: Vehicle): VehicleProfile | null {
  if (v.profileId) return getProfileById(v.profileId) ?? null;
  return matchVehicleProfile(v.manufacturer, v.model, v.name) ?? null;
}

/** Validate a proposed odometer reading against the latest recorded reading and date. */
export function validateOdometer(
  vehicle: Vehicle,
  newKm: number,
  date: ISODate,
  data: Data,
  options?: { allowCorrection?: boolean },
): OdometerValidation {
  if (!Number.isFinite(newKm) || newKm < 0) {
    return { ok: false, kind: 'invalid', delta: 0, message: 'Enter a valid odometer reading (0 or higher).' };
  }
  const prevKm = vehicle.odometer || 0;
  const delta = Math.round(newKm - prevKm);

  if (delta < 0) {
    if (options?.allowCorrection) {
      return { ok: true, kind: 'ok', delta, message: `Correction applied (${delta.toLocaleString('en-IN')} km).` };
    }
    return {
      ok: false,
      kind: 'backward',
      delta,
      message: `Cannot be less than the previous reading (${prevKm.toLocaleString('en-IN')} km). Use "Correct reading" if the previous entry was entered by mistake.`,
    };
  }
  if (delta === 0) {
    return { ok: true, kind: 'same', delta: 0, message: 'Matches the current odometer reading.' };
  }

  // Flag suspicious jumps (> 2,500 km in one update, or > 600 km/day over elapsed days)
  const latestLog = data.odometerLogs
    .filter(o => o.vehicleId === vehicle.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer)[0];
  const daysElapsed = latestLog ? Math.max(0, diffDays(latestLog.date, date)) : null;

  if (!options?.allowCorrection) {
    if (delta > 2500) {
      return {
        ok: true,
        kind: 'suspicious',
        delta,
        message: `Large jump of +${delta.toLocaleString('en-IN')} km since the last reading (${prevKm.toLocaleString('en-IN')} km). Please confirm this reading is accurate.`,
      };
    }
    if (daysElapsed !== null && daysElapsed >= 1 && delta / daysElapsed > 600) {
      return {
        ok: true,
        kind: 'suspicious',
        delta,
        message: `Unusual pace: +${delta.toLocaleString('en-IN')} km in ${daysElapsed} day${daysElapsed > 1 ? 's' : ''} (~${Math.round(delta / daysElapsed)} km/day). Please confirm.`,
      };
    }
  }
  return { ok: true, kind: 'ok', delta, message: `+${delta.toLocaleString('en-IN')} km since last reading.` };
}

function getVehicleBaseDate(v: Vehicle, data: Data, t: ISODate): ISODate {
  if (v.purchaseDate) return v.purchaseDate;
  const dates: ISODate[] = [
    ...data.serviceEvents.filter(e => e.vehicleId === v.id).map(e => e.date),
    ...data.odometerLogs.filter(o => o.vehicleId === v.id).map(o => o.date),
  ].sort();
  return dates[0] || t;
}

function classifyUrgency(
  remainingKm: number | null,
  remainingDays: number | null,
  th: MaintThresholds,
  isInspectionOnly: boolean,
): { urgency: Urgency; label: ItemStatusLabel; drivenBy: 'km' | 'time' | 'manual' } {
  const kmOverdue = remainingKm !== null && remainingKm < 0;
  const dayOverdue = remainingDays !== null && remainingDays < 0;
  const kmDue = remainingKm !== null && remainingKm === 0;
  const dayDue = remainingDays !== null && remainingDays === 0;
  const kmDueSoon = remainingKm !== null && remainingKm > 0 && remainingKm <= th.dueSoonKm;
  const dayDueSoon = remainingDays !== null && remainingDays > 0 && remainingDays <= th.dueSoonDays;
  const kmUpcoming = remainingKm !== null && remainingKm > th.dueSoonKm && remainingKm <= th.upcomingKm;
  const dayUpcoming = remainingDays !== null && remainingDays > th.dueSoonDays && remainingDays <= th.forecastDays;

  let drivenBy: 'km' | 'time' | 'manual' = 'manual';
  if (remainingKm !== null && remainingDays !== null) {
    // Compare normalized urgency: 1 day ~ 30 km
    drivenBy = remainingKm / 30 <= remainingDays ? 'km' : 'time';
  } else if (remainingKm !== null) drivenBy = 'km';
  else if (remainingDays !== null) drivenBy = 'time';

  if (kmOverdue || dayOverdue) {
    return {
      urgency: 'overdue',
      label: isInspectionOnly ? 'Inspection required' : 'Overdue',
      drivenBy: kmOverdue ? 'km' : 'time',
    };
  }
  if (kmDue || dayDue) {
    return {
      urgency: 'due',
      label: isInspectionOnly ? 'Inspection required' : 'Due',
      drivenBy: kmDue ? 'km' : 'time',
    };
  }
  if (kmDueSoon || dayDueSoon) {
    return {
      urgency: 'due-soon',
      label: isInspectionOnly ? 'Inspection required' : 'Due soon',
      drivenBy: kmDueSoon ? 'km' : 'time',
    };
  }
  if (kmUpcoming || dayUpcoming) {
    return {
      urgency: 'upcoming',
      label: isInspectionOnly ? 'Inspection required' : 'Upcoming',
      drivenBy: kmUpcoming ? 'km' : 'time',
    };
  }
  return { urgency: 'good', label: 'Good', drivenBy };
}

function computeNextService(
  v: Vehicle,
  profile: VehicleProfile,
  generalEvents: ServiceEvent[],
  baseDate: ISODate,
  t: ISODate,
  th: MaintThresholds,
): NextServicePrediction | null {
  if (!profile.milestones.length) return null;
  const fixed = profile.milestones.filter(m => !m.isRecurring);
  const recurring = profile.milestones.find(m => m.isRecurring);
  const count = generalEvents.length;
  const lastSvc = generalEvents[0] ?? null; // sorted newest first
  const lastFixedIdx = lastSvc?.serviceMilestoneId
    ? fixed.findIndex(m => m.id === lastSvc.serviceMilestoneId)
    : -1;
  const nextFixedIdx = lastFixedIdx >= 0 ? Math.max(count, lastFixedIdx + 1) : count;

  let milestone: ServiceMilestone;
  let dueKm: number | null;
  let dueDate: ISODate;
  let startKm: number;
  let startDate: ISODate;

  if (nextFixedIdx < fixed.length) {
    milestone = fixed[nextFixedIdx];
    dueKm = milestone.maxKm;
    dueDate = milestone.months ? addMonths(baseDate, milestone.months)
      : milestone.maxDays ? addDays(baseDate, milestone.maxDays) : '';
    startKm = lastSvc ? lastSvc.odometer : 0;
    startDate = lastSvc ? lastSvc.date : baseDate;
  } else if (recurring) {
    milestone = recurring;
    const stepKm = recurring.recurringKm ?? 6000;
    const stepMonths = recurring.recurringMonths ?? 6;
    const anchorKm = lastSvc ? lastSvc.odometer : (fixed[fixed.length - 1]?.maxKm ?? 0);
    const anchorDate = lastSvc ? lastSvc.date : baseDate;
    dueKm = anchorKm + stepKm;
    dueDate = addMonths(anchorDate, stepMonths);
    startKm = anchorKm;
    startDate = anchorDate;
  } else {
    return null;
  }

  const currentKm = v.odometer || 0;
  const remainingKm = dueKm !== null ? Math.round(dueKm - currentKm) : null;
  const remainingDays = dueDate ? diffDays(t, dueDate) : null;
  const cls = classifyUrgency(remainingKm, remainingDays, th, false);
  const triggeredBy: 'km' | 'time' | 'either' = cls.drivenBy === 'km' ? 'km' : cls.drivenBy === 'time' ? 'time' : 'either';

  const kmSpan = dueKm !== null && dueKm > startKm ? (currentKm - startKm) / (dueKm - startKm) : 0;
  const daySpan = dueDate && startDate ? (() => {
    const total = Math.max(1, diffDays(startDate, dueDate));
    return diffDays(startDate, t) / total;
  })() : 0;
  const progress = Math.min(1, Math.max(0, Math.max(kmSpan, daySpan)));

  const statusLabel: VehicleHealthStatus =
    cls.urgency === 'overdue' ? 'Overdue'
      : cls.urgency === 'due' || cls.urgency === 'due-soon' ? 'Due'
        : cls.urgency === 'upcoming' ? 'Upcoming'
          : 'Good';

  return {
    milestoneId: milestone.id,
    label: nextFixedIdx < fixed.length ? milestone.label : `Service #${Math.max(count, nextFixedIdx) + 1} (${recurring?.recurringKm?.toLocaleString('en-IN') ?? 6000} km / ${recurring?.recurringMonths ?? 6}m)`,
    minKm: nextFixedIdx < fixed.length ? milestone.minKm : dueKm,
    maxKm: dueKm,
    dueKm,
    dueDate,
    remainingKm,
    remainingDays,
    triggeredBy,
    urgency: cls.urgency,
    statusLabel,
    progress,
    startKm,
    startDate,
    notes: milestone.notes ?? '',
  };
}

function buildSummaryText(
  rule: ComponentRule,
  remainingKm: number | null,
  remainingDays: number | null,
  dueKm: number | null,
  dueDate: ISODate,
  deferred: boolean,
  urgency: Urgency,
): string {
  if (deferred) return 'Deferred';
  if (rule.conditionBased && !rule.intervalKm && !rule.intervalMonths && !rule.followsServiceSchedule) {
    return 'Condition-based — inspect when convenient';
  }
  const parts: string[] = [];
  if (remainingKm !== null && dueKm !== null) {
    if (remainingKm < 0) parts.push(`${Math.abs(remainingKm).toLocaleString('en-IN')} km overdue (due ${dueKm.toLocaleString('en-IN')} km)`);
    else if (remainingKm === 0) parts.push(`Due now (${dueKm.toLocaleString('en-IN')} km)`);
    else parts.push(`${remainingKm.toLocaleString('en-IN')} km left (${dueKm.toLocaleString('en-IN')} km)`);
  }
  if (remainingDays !== null && dueDate) {
    if (remainingDays < 0) parts.push(`${Math.abs(remainingDays)}d overdue`);
    else if (remainingDays === 0) parts.push('Due today');
    else parts.push(`${remainingDays}d left`);
  }
  if (!parts.length) {
    if (urgency === 'good' && rule.requiresConfirmation && !rule.intervalKm && !rule.intervalMonths) {
      return 'Verify exact interval in owner’s manual';
    }
    return rule.ruleText;
  }
  return parts.join(' · ');
}

function urgencyRank(u: Urgency, priority: Priority): number {
  const base = { overdue: 0, due: 100, 'due-soon': 200, upcoming: 300, inspection: 350, good: 1000 }[u];
  const prio = { high: 0, medium: 10, low: 20 }[priority];
  return base + prio;
}

export function evaluateVehicle(
  v: Vehicle,
  data: Data,
  thresholds?: Partial<MaintThresholds>,
  refDate: ISODate = today(),
): VehicleEvaluation {
  const th = getThresholds(thresholds);
  const profile = resolveProfile(v);
  const currentKm = v.odometer || 0;
  const serviceHistory = data.serviceEvents
    .filter(e => e.vehicleId === v.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  const generalEvents = serviceHistory.filter(e => e.generalServiceCompleted);
  const lastService = generalEvents[0]
    ? { date: generalEvents[0].date, odometer: generalEvents[0].odometer, label: generalEvents[0].serviceMilestoneLabel }
    : v.lastServiceDate
      ? { date: v.lastServiceDate, odometer: v.lastServiceOdometer ?? 0 }
      : null;

  if (!profile) {
    return {
      vehicle: v, profile: null, needsVariantConfirmation: false, schedulePendingVerification: false,
      verificationMessage: '', overallStatus: 'Good', currentOdometer: currentKm, lastService,
      nextService: null, components: [], comingUp: [], dashboardUpcoming: [],
      trackedReplacements: [], alerts: [], serviceHistory,
    };
  }

  const schedulePendingVerification = !!profile.schedulePendingVerification;
  const needsVariantConfirmation = !!profile.requiresVariantConfirmation && !v.variantConfirmed;
  const verificationMessage = profile.verificationMessage ?? '';

  if (schedulePendingVerification || needsVariantConfirmation) {
    return {
      vehicle: v,
      profile,
      needsVariantConfirmation,
      schedulePendingVerification,
      verificationMessage,
      overallStatus: 'Verify Variant',
      currentOdometer: currentKm,
      lastService,
      nextService: null,
      components: [],
      comingUp: [],
      dashboardUpcoming: [],
      trackedReplacements: profile.trackedReplacements.map(spec => {
        const rec = data.componentRecords.find(r => r.id === componentRecordId(v.id, spec.componentId));
        return {
          id: spec.id, componentId: spec.componentId, name: spec.name,
          conditionBased: spec.conditionBased, intervalKm: spec.intervalKm ?? null,
          intervalMonths: spec.intervalMonths ?? null, notes: spec.notes,
          lastOdometer: rec?.lastOdometer ?? null, lastDate: rec?.lastDate ?? '',
          kmSinceLast: rec?.lastOdometer != null ? Math.max(0, currentKm - rec.lastOdometer) : null,
          nextDueOdometer: null, nextDueDate: '', remainingKm: null, remainingDays: null,
          status: 'Verify interval', urgency: 'inspection', history: rec?.history ?? [],
        };
      }),
      alerts: [],
      serviceHistory,
    };
  }

  const baseDate = getVehicleBaseDate(v, data, refDate);
  const nextService = computeNextService(v, profile, generalEvents, baseDate, refDate, th);
  const recordMap = new Map<string, ComponentRecord>(
    data.componentRecords.filter(r => r.vehicleId === v.id).map(r => [r.componentId, r]),
  );

  // Deduplicate rules by componentId so one component can never produce duplicate maintenance entries
  const seenCompIds = new Set<string>();
  const uniqueRules = profile.components.filter(r => {
    if (seenCompIds.has(r.id)) return false;
    seenCompIds.add(r.id);
    return true;
  });

  const components: EvaluatedComponent[] = uniqueRules.map(rule => {
    const rec = recordMap.get(rule.id);
    const lastOdo = rec?.lastOdometer ?? null;
    const lastDate = rec?.lastDate ?? '';
    let nextDueKm: number | null = null;
    let nextDueDate: ISODate = '';
    let drivenBy: EvaluatedComponent['drivenBy'] = 'manual';

    if (rule.isRoutineReminder) {
      // Recurring routine reminder (e.g. Apache 500 km chain clean & lube) — independent of general service
      const anchorKm = lastOdo ?? 0;
      nextDueKm = anchorKm + (rule.intervalKm ?? 500);
      drivenBy = 'routine';
    } else if (rule.followsServiceSchedule && rule.isReplacement && (rule.intervalKm || rule.intervalMonths)) {
      // Oil / filter: if confirmed previously, calculate strictly from last confirmed service;
      // otherwise align with the first/next service milestone so skipping oil in a general service keeps it active!
      if (rec) {
        if (rule.intervalKm) nextDueKm = (rec.lastOdometer ?? 0) + rule.intervalKm;
        if (rule.intervalMonths && rec.lastDate) nextDueDate = addMonths(rec.lastDate, rule.intervalMonths);
      } else {
        const targetKm = rule.firstMilestoneKm ?? nextService?.dueKm ?? null;
        const targetDate = rule.firstMilestoneMonths ? addMonths(baseDate, rule.firstMilestoneMonths) : (nextService?.dueDate ?? '');
        nextDueKm = targetKm;
        nextDueDate = targetDate;
      }
    } else if (!rule.followsServiceSchedule && (rule.intervalKm || rule.intervalMonths)) {
      // Standalone fixed interval (spark plug 12k/12m, air filter 12k, fork oil 18k, CVT 24k, fuel hose 36m, clutch inspection 24k, evap 18k)
      if (rec) {
        if (rule.intervalKm) nextDueKm = (rec.lastOdometer ?? 0) + rule.intervalKm;
        if (rule.intervalMonths && rec.lastDate) nextDueDate = addMonths(rec.lastDate, rule.intervalMonths);
      } else {
        nextDueKm = rule.firstMilestoneKm ?? rule.intervalKm ?? null;
        const initMonths = rule.firstMilestoneMonths ?? rule.intervalMonths;
        nextDueDate = initMonths ? addMonths(baseDate, initMonths) : '';
      }
    } else if (rule.followsServiceSchedule && nextService) {
      // Scheduled inspection / clean / adjust / lubricate
      nextDueKm = nextService.dueKm;
      nextDueDate = nextService.dueDate;
      if (rule.conditionBased) drivenBy = 'condition';
    } else if (rule.conditionBased) {
      drivenBy = 'condition';
    }

    const remainingKm = nextDueKm !== null ? Math.round(nextDueKm - currentKm) : null;
    const remainingDays = nextDueDate ? diffDays(refDate, nextDueDate) : null;
    const isInspectionOnly = !rule.isReplacement && !rule.isRoutineReminder;

    const deferred = !!(
      (rec?.deferredUntilDate && rec.deferredUntilDate > refDate) ||
      (rec?.deferredUntilKm != null && rec.deferredUntilKm > currentKm)
    );

    let urgency: Urgency = 'good';
    let status: ItemStatusLabel = 'Good';

    if (deferred) {
      urgency = 'good';
      status = 'Deferred';
    } else if (!rule.isRoutineReminder && !rule.intervalKm && !rule.intervalMonths && !rule.followsServiceSchedule) {
      urgency = 'good';
      status = rule.requiresConfirmation ? 'Verify interval' : 'Good';
    } else {
      const cls = classifyUrgency(remainingKm, remainingDays, th, isInspectionOnly);
      urgency = cls.urgency;
      status = cls.label;
      if (drivenBy !== 'routine' && drivenBy !== 'condition') drivenBy = cls.drivenBy;
    }

    const firstMilestone = rule.firstMilestoneKm && rule.firstMilestoneMonths
      ? `${rule.firstMilestoneKm.toLocaleString('en-IN')} km / ${rule.firstMilestoneMonths}m`
      : rule.firstMilestoneKm
        ? `${rule.firstMilestoneKm.toLocaleString('en-IN')} km`
        : rule.firstMilestoneMonths
          ? `${rule.firstMilestoneMonths}m`
          : rule.followsServiceSchedule ? 'Every scheduled service' : 'Condition-based';

    const alertKey = `${v.id}:${rule.id}:${nextDueKm ?? 'nk'}:${nextDueDate || 'nd'}`;
    const rank = urgencyRank(urgency, rule.priority) + (rule.isRoutineReminder ? 5 : 0);

    return {
      vehicleId: v.id,
      manufacturer: profile.manufacturer,
      model: profile.model,
      modelYear: profile.modelYear,
      variant: v.variant || profile.variant,
      componentId: rule.id,
      componentName: rule.name,
      componentCategory: rule.category,
      sectionIds: rule.sectionIds,
      action: rule.action,
      actionLabel: ACTION_LABELS[rule.action],
      isReplacement: rule.isReplacement,
      isRoutineReminder: !!rule.isRoutineReminder,
      conditionBased: !!rule.conditionBased,
      followsServiceSchedule: !!rule.followsServiceSchedule,
      intervalKm: rule.intervalKm ?? null,
      intervalMonths: rule.intervalMonths ?? null,
      firstMilestone,
      lastServiceOdometer: lastOdo,
      lastServiceDate: lastDate,
      nextDueOdometer: nextDueKm,
      nextDueDate,
      remainingKm,
      remainingDays,
      drivenBy,
      priority: rule.priority,
      urgency,
      status,
      deferred,
      deferredUntilDate: rec?.deferredUntilDate,
      deferredUntilKm: rec?.deferredUntilKm,
      source: rule.sourceRef,
      ruleText: rule.ruleText,
      recommendation: rule.recommendation,
      requiresConfirmation: !!rule.requiresConfirmation,
      replaceCheckKm: rule.replaceCheckKm ?? null,
      history: rec?.history ?? [],
      serviceGroup: rule.serviceGroup,
      trackInServiceForm: rule.trackInServiceForm,
      alertKey,
      rank,
      summaryText: buildSummaryText(rule, remainingKm, remainingDays, nextDueKm, nextDueDate, deferred, urgency),
    };
  });

  // Sort by urgency then remaining distance/days
  const byUrgency = (a: EvaluatedComponent, b: EvaluatedComponent) =>
    a.rank - b.rank ||
    (a.remainingKm ?? 1e9) - (b.remainingKm ?? 1e9) ||
    (a.remainingDays ?? 1e9) - (b.remainingDays ?? 1e9);

  // Coming up (30–60 days forecast): strictly relevant items only, never items thousands of km away
  const comingUp = components
    .filter(c => !c.deferred && c.urgency !== 'good')
    .sort(byUrgency);

  // Clean dashboard list: prioritise replacements, routine reminders, and high-priority inspections (cap at 5 so dashboard stays minimal)
  const dashboardUpcoming = comingUp
    .filter(c => c.isReplacement || c.isRoutineReminder || c.priority === 'high' || c.urgency === 'overdue' || c.urgency === 'due')
    .slice(0, 5);
  if (!dashboardUpcoming.length && comingUp.length) {
    dashboardUpcoming.push(...comingUp.slice(0, 4));
  }

  // Deduplicated actionable alerts for bell & notifications
  const alertMap = new Map<string, EvaluatedComponent>();
  for (const c of comingUp) {
    if (c.urgency === 'overdue' || c.urgency === 'due' || c.urgency === 'due-soon' || (c.urgency === 'upcoming' && (c.isReplacement || c.isRoutineReminder || c.priority === 'high'))) {
      if (!alertMap.has(c.alertKey)) alertMap.set(c.alertKey, c);
    }
  }
  const alerts = [...alertMap.values()].sort(byUrgency);

  // Overall vehicle status
  const hasOverdue = (nextService?.urgency === 'overdue') || comingUp.some(c => c.urgency === 'overdue' && (c.isReplacement || c.isRoutineReminder));
  const hasDue = (nextService?.urgency === 'due' || nextService?.urgency === 'due-soon') || comingUp.some(c => (c.urgency === 'due' || c.urgency === 'due-soon') && (c.isReplacement || c.isRoutineReminder));
  const hasUpcoming = (nextService?.urgency === 'upcoming') || comingUp.length > 0;
  const overallStatus: VehicleHealthStatus = hasOverdue ? 'Overdue' : hasDue ? 'Due' : hasUpcoming ? 'Upcoming' : 'Good';

  // Independent Component Replacement Tracker
  const trackedReplacements: TrackedReplacementStatus[] = profile.trackedReplacements.map(spec => {
    const rec = recordMap.get(spec.componentId);
    const lastOdo = rec?.lastOdometer ?? null;
    const lastDate = rec?.lastDate ?? '';
    const kmSinceLast = lastOdo !== null ? Math.max(0, currentKm - lastOdo) : null;
    // Fixed intervals only when manufacturer specifies them — NEVER invent replacement km for tyres/pads/shoes/clutch/battery
    let nextDueKm: number | null = null;
    let nextDueDate: ISODate = '';
    if (!spec.conditionBased) {
      if (spec.intervalKm) nextDueKm = (lastOdo ?? 0) + spec.intervalKm;
      if (spec.intervalMonths && (lastDate || baseDate)) nextDueDate = addMonths(lastDate || baseDate, spec.intervalMonths);
    }
    const remainingKm = nextDueKm !== null ? Math.round(nextDueKm - currentKm) : null;
    const remainingDays = nextDueDate ? diffDays(refDate, nextDueDate) : null;
    const cls = (remainingKm !== null || remainingDays !== null)
      ? classifyUrgency(remainingKm, remainingDays, th, false)
      : { urgency: 'good' as Urgency, label: 'Good' as ItemStatusLabel };
    return {
      id: spec.id,
      componentId: spec.componentId,
      name: spec.name,
      conditionBased: spec.conditionBased,
      intervalKm: spec.intervalKm ?? null,
      intervalMonths: spec.intervalMonths ?? null,
      notes: spec.notes,
      lastOdometer: lastOdo,
      lastDate,
      kmSinceLast,
      nextDueOdometer: nextDueKm,
      nextDueDate,
      remainingKm,
      remainingDays,
      status: spec.conditionBased ? 'Inspection required' : cls.label,
      urgency: spec.conditionBased ? 'good' : cls.urgency,
      history: rec?.history ?? [],
    };
  });

  return {
    vehicle: v,
    profile,
    needsVariantConfirmation,
    schedulePendingVerification,
    verificationMessage,
    overallStatus,
    currentOdometer: currentKm,
    lastService,
    nextService,
    components,
    comingUp,
    dashboardUpcoming,
    trackedReplacements,
    alerts,
    serviceHistory,
  };
}

/** Evaluate every unique master vehicle from the consolidated database (never duplicates Jupiter or Apache). */
export function evaluateAllVehicles(data: Data, thresholds?: Partial<MaintThresholds>, refDate: ISODate = today()): VehicleEvaluation[] {
  const consolidated = consolidateVehicleData(data);
  const seenKeys = new Set<string>();
  const uniqueVehicles: Vehicle[] = [];
  for (const v of consolidated.vehicles) {
    const k = canonicalVehicleKey(v);
    if (seenKeys.has(k)) continue;
    seenKeys.add(k);
    uniqueVehicles.push(v);
  }
  return uniqueVehicles.map(v => evaluateVehicle(v, consolidated, thresholds, refDate));
}
