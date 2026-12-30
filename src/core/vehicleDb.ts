/**
 * Backend manufacturer-specific vehicle maintenance database.
 * Each vehicle profile is completely independent — never mix rules across models.
 * Adding a new vehicle in the future only requires adding a profile entry here.
 */

export type MaintenanceAction =
  | 'replace'
  | 'inspect'
  | 'clean'
  | 'adjust'
  | 'lubricate'
  | 'top-up'
  | 'maintain'
  | 'inspect-adjust'
  | 'inspect-clean'
  | 'inspect-test'
  | 'inspect-tighten'
  | 'clean-lubricate'
  | 'inspect-clean-lubricate'
  | 'inspect-adjust-lubricate'
  | 'inspect-clean-lubricate-adjust';

export type ComponentCategory =
  | 'engine'
  | 'oil-filter'
  | 'intake-fuel'
  | 'ignition'
  | 'brakes'
  | 'tyres-wheels'
  | 'suspension-steering'
  | 'transmission-cvt'
  | 'chain-sprocket'
  | 'battery-electrical'
  | 'cables-controls'
  | 'inspections'
  | 'general';

export type MaintenanceSectionId =
  | 'general-schedule'
  | 'engine'
  | 'oil-filter'
  | 'intake-fuel'
  | 'ignition'
  | 'brakes'
  | 'tyres-wheels'
  | 'suspension-steering'
  | 'transmission-cvt'
  | 'chain-sprocket'
  | 'battery-electrical'
  | 'cables-controls'
  | 'periodic-inspections'
  | 'replacement-intervals'
  | 'manufacturer-recommendations';

export type Priority = 'low' | 'medium' | 'high';

export interface ServiceMilestone {
  id: string;
  label: string;
  minKm: number;
  maxKm: number;
  months?: number;
  minDays?: number;
  maxDays?: number;
  isRecurring?: boolean;
  recurringKm?: number;
  recurringMonths?: number;
  notes?: string;
}

export interface ComponentRule {
  id: string;
  name: string;
  category: ComponentCategory;
  sectionIds: MaintenanceSectionId[];
  action: MaintenanceAction;
  /** True only when the manufacturer explicitly calls for replacement on a schedule (never true for inspect-only rules). */
  isReplacement: boolean;
  /** Fixed km interval (null/undefined if condition-based or scheduled-service-aligned). */
  intervalKm?: number | null;
  /** Fixed time interval in months (null/undefined if none). */
  intervalMonths?: number | null;
  /** First applicable milestone km (e.g. 750 for first service, 6000, 12000, etc.). */
  firstMilestoneKm?: number | null;
  /** First applicable milestone in months. */
  firstMilestoneMonths?: number | null;
  /** True if item follows every scheduled general service interval. */
  followsServiceSchedule?: boolean;
  /** True if replacement/service occurs on condition rather than fixed km/time. */
  conditionBased?: boolean;
  /** True if this is a frequent user routine reminder (e.g., 500 km chain lube), separate from general service. */
  isRoutineReminder?: boolean;
  /** True if the user must explicitly confirm completion / exact variant interval. */
  requiresConfirmation?: boolean;
  /** Optional inspection replacement-check hint (e.g. "replace if required around 18,000 km"). */
  replaceCheckKm?: number | null;
  /** Human-readable manufacturer rule text. */
  ruleText: string;
  /** Detailed manufacturer recommendation shown on the full reference page. */
  recommendation: string;
  /** Priority for ordering alerts. */
  priority: Priority;
  /** Exact source reference (manual + section). */
  sourceRef: string;
  /** Short group label used in the Record Service checklist. */
  serviceGroup?: 'Oil & Filters' | 'Engine & Intake' | 'Brakes & Tyres' | 'Chain & Sprocket' | 'Transmission / CVT' | 'Suspension & Controls' | 'Electrical & Other';
  /** If true, shown as a default selectable checkbox in Record Service. */
  trackInServiceForm?: boolean;
}

export interface TrackedReplacementSpec {
  id: string;
  componentId: string;
  name: string;
  conditionBased: boolean;
  intervalKm?: number | null;
  intervalMonths?: number | null;
  notes: string;
}

export interface VehicleProfile {
  id: string;
  manufacturer: string;
  model: string;
  modelYear: string;
  variant: string;
  defaultPurchaseDate?: string;
  category: 'Motorcycle' | 'Scooter';
  engineSpec: string;
  fuelType: string;
  trackingMethod: 'odometer-km';
  engineOilSpec: string;
  manualTitle: string;
  manualUrl: string;
  manualDirectoryUrl: string;
  manualRevision: string;
  /** When true, the schedule must not activate silently until the user confirms the exact variant. */
  requiresVariantConfirmation?: boolean;
  /** When true, no maintenance schedule is verified yet — block schedule activation and prompt verification. */
  schedulePendingVerification?: boolean;
  verificationMessage?: string;
  /** Brake configuration choices for variants that differ (e.g. Drum vs Disc). */
  brakeVariants?: string[];
  hasChainSystem: boolean;
  hasCvtSystem: boolean;
  milestones: ServiceMilestone[];
  components: ComponentRule[];
  trackedReplacements: TrackedReplacementSpec[];
  recommendations: { title: string; detail: string; sourceRef: string }[];
  matchKeywords: string[];
}

export interface MaintenanceSectionMeta {
  id: MaintenanceSectionId;
  number: number;
  title: string;
  description: string;
  apacheOnly?: boolean;
  scooterOnly?: boolean;
}

export const TVS_MANUAL_DIRECTORY_URL = 'https://www.tvsmotor.com/our-service/user-manual';
export const APACHE_MANUAL_URL = 'https://www.tvsmotor.com/-/media/Feature/Owners/AfterAug2025/TVS-Apache-RTR-160-4V---USD.pdf';
export const JUPITER_110_MANUAL_URL = 'https://www.tvsmotor.com/-/media/Feature/Owners/UserManual2026/TVS-Jupiter110--Drum--Drum-Alloy.pdf';

export const ACTION_LABELS: Record<MaintenanceAction, string> = {
  replace: 'Replace',
  inspect: 'Inspect',
  clean: 'Clean',
  adjust: 'Adjust',
  lubricate: 'Lubricate',
  'top-up': 'Top up',
  maintain: 'Maintain',
  'inspect-adjust': 'Inspect & adjust',
  'inspect-clean': 'Inspect & clean',
  'inspect-test': 'Inspect & test',
  'inspect-tighten': 'Inspect & tighten',
  'clean-lubricate': 'Clean & lubricate',
  'inspect-clean-lubricate': 'Inspect, clean & lubricate',
  'inspect-adjust-lubricate': 'Inspect, adjust & lubricate',
  'inspect-clean-lubricate-adjust': 'Inspect, clean, lubricate & adjust',
};

export const MAINTENANCE_SECTIONS: MaintenanceSectionMeta[] = [
  { id: 'general-schedule', number: 1, title: 'General servicing schedule', description: 'Manufacturer kilometre and time milestones (whichever occurs first).' },
  { id: 'engine', number: 2, title: 'Engine maintenance', description: 'Valve/tappet clearance, clutch, oil cooler, and breather hoses.' },
  { id: 'oil-filter', number: 3, title: 'Oil and filter maintenance', description: 'Recommended oil specification, filters, and oil strainer servicing.' },
  { id: 'intake-fuel', number: 4, title: 'Air intake and fuel system', description: 'Air cleaner element, fuel filter, hoses, clamps, and emission controls.' },
  { id: 'ignition', number: 5, title: 'Spark plug and ignition', description: 'Spark plug inspection and replacement schedule.' },
  { id: 'brakes', number: 6, title: 'Braking system', description: 'Brake inspection, adjustment, pads/shoes, cams, and fluid.' },
  { id: 'tyres-wheels', number: 7, title: 'Tyres and wheels', description: 'Condition-based tyre wear checks and wheel safety inspections.' },
  { id: 'suspension-steering', number: 8, title: 'Suspension and steering', description: 'Front fork oil, suspension travel, and steering bearing maintenance.' },
  { id: 'transmission-cvt', number: 9, title: 'Transmission / CVT system', description: 'CVT belt, rollers, clutch shoe, variator cover, and transmission oil.', scooterOnly: true },
  { id: 'chain-sprocket', number: 10, title: 'Chain and sprocket system', description: 'Drive chain cleaning, lubrication, tensioning, and sprocket wear.', apacheOnly: true },
  { id: 'battery-electrical', number: 11, title: 'Battery and electrical system', description: 'Battery voltage inspection, terminals, and electrical testing.' },
  { id: 'cables-controls', number: 12, title: 'Cables and controls', description: 'Throttle grip, throttle cable, clutch cable, and fasteners.' },
  { id: 'periodic-inspections', number: 13, title: 'Periodic inspections', description: 'All inspection-only and non-replacement checks performed at service.' },
  { id: 'replacement-intervals', number: 14, title: 'Replacement intervals', description: 'Components with scheduled or condition-based replacement requirements.' },
  { id: 'manufacturer-recommendations', number: 15, title: 'Manufacturer service recommendations', description: 'Official specifications, fluids, and variant notes.' },
];

const APACHE_SOURCE = 'TVS Apache RTR 160 4V Owner’s Manual (Post-Aug 2025 OBD II B)';
const JUPITER_110_SOURCE = 'TVS Jupiter 110 Owner’s Manual (2026, Provisional Reference)';

export const VEHICLE_PROFILES: VehicleProfile[] = [
  // ───────────────────────────────────────────────────────────────────────────
  // VEHICLE 01 — TVS APACHE RTR 160 4V
  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'tvs-apache-rtr-160-4v-2025',
    manufacturer: 'TVS Motor Company',
    model: 'Apache RTR 160 4V',
    modelYear: '2025+',
    variant: 'Post-August 2025 OBD II B (USD)',
    defaultPurchaseDate: '2025-08-31',
    category: 'Motorcycle',
    engineSpec: '159.7 cc',
    fuelType: 'Petrol',
    trackingMethod: 'odometer-km',
    engineOilSpec: 'TVS TRU4 Fully Synthetic, SAE 10W30, API-SL, JASO MA2',
    manualTitle: 'TVS Apache RTR 160 4V – USD (Post-Aug 2025)',
    manualUrl: APACHE_MANUAL_URL,
    manualDirectoryUrl: TVS_MANUAL_DIRECTORY_URL,
    manualRevision: 'AfterAug2025 · OBD II B',
    brakeVariants: ['Dual Disc / ABS', 'Single Disc'],
    hasChainSystem: true,
    hasCvtSystem: false,
    matchKeywords: ['apache', 'rtr 160', 'rtr160', '160 4v', '1604v'],
    milestones: [
      { id: 'apa-s1', label: 'First service', minKm: 500, maxKm: 750, months: 1, notes: '500–750 km or 1 month, whichever comes first.' },
      { id: 'apa-s2', label: 'Second service', minKm: 5000, maxKm: 6000, months: 6, notes: '5,000–6,000 km or 6 months, whichever comes first.' },
      { id: 'apa-s3', label: 'Third service', minKm: 11500, maxKm: 12000, months: 12, notes: '11,500–12,000 km or 12 months, whichever comes first.' },
      { id: 'apa-sub', label: 'Subsequent service', minKm: 6000, maxKm: 6000, months: 6, isRecurring: true, recurringKm: 6000, recurringMonths: 6, notes: 'Every 6,000 km or 6 months, whichever comes first.' },
    ],
    components: [
      {
        id: 'apa-engine-oil', name: 'Engine oil', category: 'oil-filter',
        sectionIds: ['oil-filter', 'engine', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 6000, intervalMonths: 6, firstMilestoneKm: 750, firstMilestoneMonths: 1,
        followsServiceSchedule: true, requiresConfirmation: true,
        ruleText: 'First, second and third scheduled services; thereafter every 6,000 km',
        recommendation: 'Use TVS TRU4 Fully Synthetic, SAE 10W30, API-SL, JASO MA2 only. Do not use scooter JASO MB oil.',
        priority: 'high', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Oil & Filters', trackInServiceForm: true,
      },
      {
        id: 'apa-oil-filter', name: 'Oil filter (paper)', category: 'oil-filter',
        sectionIds: ['oil-filter', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 6000, intervalMonths: 6, firstMilestoneKm: 750, firstMilestoneMonths: 1,
        followsServiceSchedule: true, requiresConfirmation: true,
        ruleText: 'With scheduled engine oil replacement',
        recommendation: 'Replace the paper oil filter element every time the engine oil is replaced.',
        priority: 'high', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Oil & Filters', trackInServiceForm: true,
      },
      {
        id: 'apa-oil-strainer', name: 'Oil strainer', category: 'oil-filter',
        sectionIds: ['oil-filter', 'periodic-inspections'],
        action: 'clean', isReplacement: false,
        intervalKm: 6000, intervalMonths: 6, firstMilestoneKm: 750, firstMilestoneMonths: 1,
        followsServiceSchedule: true, requiresConfirmation: true,
        ruleText: 'With scheduled oil servicing',
        recommendation: 'Clean the oil strainer thoroughly during scheduled engine oil servicing.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Oil & Filters', trackInServiceForm: true,
      },
      {
        id: 'apa-spark-plug', name: 'Spark plug', category: 'ignition',
        sectionIds: ['ignition', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 12000, intervalMonths: 12, firstMilestoneKm: 12000, firstMilestoneMonths: 12,
        requiresConfirmation: true,
        ruleText: '12,000 km or 12 months, whichever comes first',
        recommendation: 'Inspect at intermediate services; replace every 12,000 km or 12 months, whichever comes first.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake', trackInServiceForm: true,
      },
      {
        id: 'apa-air-filter', name: 'Air cleaner element', category: 'intake-fuel',
        sectionIds: ['intake-fuel', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 12000, intervalMonths: null, firstMilestoneKm: 12000, firstMilestoneMonths: null,
        requiresConfirmation: true,
        ruleText: 'Every 12,000 km',
        recommendation: 'Replace every 12,000 km (or earlier if ridden frequently in dusty conditions).',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake', trackInServiceForm: true,
      },
      {
        id: 'apa-tappet', name: 'Tappet clearance', category: 'engine',
        sectionIds: ['engine', 'periodic-inspections'],
        action: 'inspect-adjust', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'At scheduled intervals',
        recommendation: 'Inspect valve/tappet clearance at scheduled services and adjust if required.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake', trackInServiceForm: true,
      },
      {
        id: 'apa-clutch-plates', name: 'Clutch plates', category: 'engine',
        sectionIds: ['engine', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect', isReplacement: false,
        intervalKm: 24000, firstMilestoneKm: 24000,
        conditionBased: true, replaceCheckKm: 24000, requiresConfirmation: true,
        ruleText: 'Every 24,000 km inspection / replacement if required',
        recommendation: 'Inspection item — do not treat as automatic replacement. Inspect every 24,000 km and replace only if worn or slipping.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake', trackInServiceForm: true,
      },
      {
        id: 'apa-oil-cooler-fins', name: 'Oil cooler fins', category: 'engine',
        sectionIds: ['engine', 'periodic-inspections'],
        action: 'inspect-clean', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled inspections',
        recommendation: 'Inspect and gently clean debris/mud from oil cooler fins to maintain cooling efficiency.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake',
      },
      {
        id: 'apa-oil-cooler-pipes', name: 'Oil cooler pipes', category: 'engine',
        sectionIds: ['engine', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect', isReplacement: false,
        followsServiceSchedule: true, replaceCheckKm: 18000,
        ruleText: 'Inspect periodically; replace if required around 18,000 km',
        recommendation: 'Check for leaks, cracks or hardening at scheduled services. Replace only if required around 18,000 km.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake',
      },
      {
        id: 'apa-breather-hose', name: 'Engine breather hose', category: 'engine',
        sectionIds: ['engine', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect', isReplacement: false,
        followsServiceSchedule: true, replaceCheckKm: 24000,
        ruleText: 'Inspect periodically; replace if required around 24,000 km',
        recommendation: 'Check for kinks, cracks or blockage at scheduled services. Replace only if required around 24,000 km.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake',
      },
      {
        id: 'apa-fuel-filter', name: 'Fuel filter', category: 'intake-fuel',
        sectionIds: ['intake-fuel', 'periodic-inspections'],
        action: 'inspect', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect at scheduled services and replace only if clogged or instructed by service centre.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake',
      },
      {
        id: 'apa-fuel-hoses', name: 'Fuel hoses and clamps', category: 'intake-fuel',
        sectionIds: ['intake-fuel', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect', isReplacement: false,
        followsServiceSchedule: true, replaceCheckKm: 24000,
        ruleText: 'Scheduled services; replacement if required around 24,000 km',
        recommendation: 'Inspect for leaks, perishing or loose clamps at scheduled services. Replace if required around 24,000 km.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Engine & Intake',
      },
      {
        id: 'apa-fork-oil', name: 'Front fork oil', category: 'suspension-steering',
        sectionIds: ['suspension-steering', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 18000, firstMilestoneKm: 18000, requiresConfirmation: true,
        ruleText: 'Every 18,000 km',
        recommendation: 'Replace front fork oil every 18,000 km to maintain USD fork damping and seal life.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Suspension & Controls', trackInServiceForm: true,
      },
      {
        id: 'apa-steering', name: 'Steering', category: 'suspension-steering',
        sectionIds: ['suspension-steering', 'periodic-inspections'],
        action: 'inspect-clean-lubricate', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect steering play/smoothness, clean and lubricate steering bearings at scheduled services.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'apa-throttle-grip', name: 'Throttle grip', category: 'cables-controls',
        sectionIds: ['cables-controls', 'periodic-inspections'],
        action: 'lubricate', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Lubricate throttle grip and verify smooth return free play.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'apa-clutch-cable', name: 'Clutch cable', category: 'cables-controls',
        sectionIds: ['cables-controls', 'periodic-inspections'],
        action: 'inspect-adjust-lubricate', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect for fraying, adjust free play, and lubricate at scheduled services.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'apa-drive-chain', name: 'Drive chain', category: 'chain-sprocket',
        sectionIds: ['chain-sprocket', 'periodic-inspections'],
        action: 'maintain', isReplacement: false,
        intervalKm: 500, firstMilestoneKm: 500,
        isRoutineReminder: true, requiresConfirmation: true,
        ruleText: 'Inspect, clean, lubricate and adjust regularly; 500 km recurring reminder',
        recommendation: 'Recurring routine maintenance — clean, lubricate and check slack roughly every 500 km (sooner after rain or dusty rides). Not a general-service replacement.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Chain & Sprocket', trackInServiceForm: true,
      },
      {
        id: 'apa-sprockets', name: 'Chain & front/rear sprockets (wear)', category: 'chain-sprocket',
        sectionIds: ['chain-sprocket', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect', isReplacement: false,
        conditionBased: true, followsServiceSchedule: true,
        ruleText: 'Condition-based replacement when worn',
        recommendation: 'Inspect chain stretch and sprocket tooth hooking; replace chain and sprockets as a set when worn.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Chain & Sprocket', trackInServiceForm: true,
      },
      {
        id: 'apa-suspension', name: 'Front and rear suspension', category: 'suspension-steering',
        sectionIds: ['suspension-steering', 'periodic-inspections'],
        action: 'inspect', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect front USD forks for oil leaks and rear monoshock for damping/leakage.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'apa-fasteners', name: 'Fasteners', category: 'cables-controls',
        sectionIds: ['cables-controls', 'periodic-inspections'],
        action: 'inspect-tighten', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect and tighten all critical chassis, axle, and engine-mount fasteners.',
        priority: 'low', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'apa-brakes', name: 'Brake system', category: 'brakes',
        sectionIds: ['brakes', 'periodic-inspections'],
        action: 'inspect', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect front and rear discs, calipers, lever feel, lines, and pad thickness at scheduled services.',
        priority: 'high', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Brakes & Tyres', trackInServiceForm: true,
      },
      {
        id: 'apa-brake-fluid', name: 'Brake fluid', category: 'brakes',
        sectionIds: ['brakes', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        conditionBased: false, requiresConfirmation: true,
        ruleText: 'Use exact variant-specific manual interval — replace when due',
        recommendation: 'Verify exact interval for your brake/ABS variant in the post-Aug 2025 OBD II B owner’s manual before replacing. Inspect fluid level and colour at each service.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Brakes & Tyres', trackInServiceForm: true,
      },
      {
        id: 'apa-battery', name: 'Battery', category: 'battery-electrical',
        sectionIds: ['battery-electrical', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect-test', isReplacement: false,
        followsServiceSchedule: true, conditionBased: true,
        ruleText: 'Scheduled services (replace only if worn/failed)',
        recommendation: 'Inspect terminals and test charging/resting voltage at scheduled services. Condition-based replacement.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Electrical & Other', trackInServiceForm: true,
      },
      {
        id: 'apa-tyres', name: 'Tyres', category: 'tyres-wheels',
        sectionIds: ['tyres-wheels', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect', isReplacement: false,
        conditionBased: true, followsServiceSchedule: true,
        ruleText: 'Condition-based — inspect and replace when worn',
        recommendation: 'Check tread depth indicators, sidewall cracks, punctures, and pressure regularly. Never use an invented fixed km replacement interval.',
        priority: 'medium', sourceRef: APACHE_SOURCE,
        serviceGroup: 'Brakes & Tyres',
      },
    ],
    trackedReplacements: [
      { id: 'tr-apa-ft', componentId: 'apa-front-tyre', name: 'Front tyre', conditionBased: true, notes: 'Replace based on tread wear indicator, age, or damage.' },
      { id: 'tr-apa-rt', componentId: 'apa-rear-tyre', name: 'Rear tyre', conditionBased: true, notes: 'Replace based on tread wear indicator, age, or damage.' },
      { id: 'tr-apa-fbp', componentId: 'apa-front-brake-pads', name: 'Front brake pads', conditionBased: true, notes: 'Replace when friction material reaches wear limit.' },
      { id: 'tr-apa-rbp', componentId: 'apa-rear-brake-pads', name: 'Rear brake pads', conditionBased: true, notes: 'Replace when friction material reaches wear limit.' },
      { id: 'tr-apa-oil', componentId: 'apa-engine-oil', name: 'Engine oil', conditionBased: false, intervalKm: 6000, intervalMonths: 6, notes: 'TVS TRU4 Fully Synthetic, SAE 10W30, API-SL, JASO MA2.' },
      { id: 'tr-apa-of', componentId: 'apa-oil-filter', name: 'Oil filter (paper)', conditionBased: false, intervalKm: 6000, intervalMonths: 6, notes: 'Replace with scheduled engine oil change.' },
      { id: 'tr-apa-sp', componentId: 'apa-spark-plug', name: 'Spark plug', conditionBased: false, intervalKm: 12000, intervalMonths: 12, notes: '12,000 km or 12 months, whichever comes first.' },
      { id: 'tr-apa-af', componentId: 'apa-air-filter', name: 'Air filter', conditionBased: false, intervalKm: 12000, notes: 'Every 12,000 km.' },
      { id: 'tr-apa-cp', componentId: 'apa-clutch-plates', name: 'Clutch plates', conditionBased: true, intervalKm: 24000, notes: 'Inspect at 24,000 km; replace only if required.' },
      { id: 'tr-apa-ch', componentId: 'apa-chain-set', name: 'Drive chain', conditionBased: true, notes: 'Condition-based replacement (separate from 500 km cleaning reminder).' },
      { id: 'tr-apa-spr', componentId: 'apa-sprockets', name: 'Front and rear sprockets', conditionBased: true, notes: 'Inspect tooth wear; normally replaced together with the chain.' },
      { id: 'tr-apa-bf', componentId: 'apa-brake-fluid', name: 'Brake fluid', conditionBased: false, notes: 'Use exact variant-specific manual interval.' },
      { id: 'tr-apa-bat', componentId: 'apa-battery', name: 'Battery', conditionBased: true, notes: 'Condition-based replacement after load/voltage test.' },
      { id: 'tr-apa-fo', componentId: 'apa-fork-oil', name: 'Front fork oil', conditionBased: false, intervalKm: 18000, notes: 'Every 18,000 km.' },
    ],
    recommendations: [
      { title: 'Engine oil specification', detail: 'TVS TRU4 Fully Synthetic, SAE 10W30, API-SL, JASO MA2.', sourceRef: APACHE_SOURCE },
      { title: 'Drive chain care', detail: 'Routine cleaning & lubrication reminder every 500 km — separate from scheduled service replacements.', sourceRef: APACHE_SOURCE },
      { title: 'Brake fluid variant check', detail: 'Confirm exact brake fluid replacement interval for your OBD II B brake/ABS variant in the official manual.', sourceRef: APACHE_SOURCE },
      { title: 'Service milestone rule', detail: 'Use whichever occurs first: odometer kilometres or elapsed months from purchase / last service.', sourceRef: APACHE_SOURCE },
      { title: 'Inspection vs replacement', detail: 'Inspected items (clutch plates, hoses, tyres, brakes) must be physically assessed before replacing.', sourceRef: APACHE_SOURCE },
    ],
  },

  // ───────────────────────────────────────────────────────────────────────────
  // VEHICLE 02 — TVS JUPITER 110 (Provisional Reference — Confirm Variant)
  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'tvs-jupiter-110-2026',
    manufacturer: 'TVS Motor Company',
    model: 'TVS Jupiter',
    modelYear: '2026',
    variant: 'Jupiter 110 (Provisional Reference)',
    defaultPurchaseDate: '2026-09-27',
    category: 'Scooter',
    engineSpec: '113.3 cc (confirm exact 110 variant)',
    fuelType: 'Petrol',
    trackingMethod: 'odometer-km',
    engineOilSpec: 'TVS TRU4 SKUUTA, SAE 10W30, API-SL, JASO MB',
    manualTitle: 'TVS Jupiter 110 – Drum / Drum Alloy (2026)',
    manualUrl: JUPITER_110_MANUAL_URL,
    manualDirectoryUrl: TVS_MANUAL_DIRECTORY_URL,
    manualRevision: 'UserManual2026 · Provisional',
    requiresVariantConfirmation: true,
    verificationMessage: 'Confirm whether this scooter is a TVS Jupiter 110 or Jupiter 125 before activating the maintenance schedule. Do not silently apply the 110 schedule to a 125.',
    brakeVariants: ['Drum', 'Drum Alloy', 'Disc / SmartXonnect'],
    hasChainSystem: false,
    hasCvtSystem: true,
    matchKeywords: ['jupiter 110', 'jupiter110', 'jupiter'],
    milestones: [
      { id: 'jup-s1', label: 'First service', minKm: 500, maxKm: 750, minDays: 30, maxDays: 60, months: 2, notes: '500–750 km or 30–60 days, whichever comes first.' },
      { id: 'jup-s2', label: 'Second service', minKm: 5500, maxKm: 6000, months: 6, notes: '5,500–6,000 km or 6 months, whichever comes first.' },
      { id: 'jup-s3', label: 'Third service', minKm: 11500, maxKm: 12000, months: 12, notes: '11,500–12,000 km or 12 months, whichever comes first.' },
      { id: 'jup-sub', label: 'Subsequent service', minKm: 6000, maxKm: 6000, months: 6, isRecurring: true, recurringKm: 6000, recurringMonths: 6, notes: 'Every 6,000 km or 6 months, whichever comes first.' },
    ],
    components: [
      {
        id: 'jup-engine-oil', name: 'Engine oil', category: 'oil-filter',
        sectionIds: ['oil-filter', 'engine', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 6000, intervalMonths: 6, firstMilestoneKm: 750, firstMilestoneMonths: 2,
        followsServiceSchedule: true, requiresConfirmation: true,
        ruleText: 'First, second and third scheduled services; thereafter every 6,000 km',
        recommendation: 'Use TVS TRU4 SKUUTA, SAE 10W30, API-SL, JASO MB (scooter oil — never mix with motorcycle JASO MA2 oil).',
        priority: 'high', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Oil & Filters', trackInServiceForm: true,
      },
      {
        id: 'jup-oil-strainer', name: 'Oil strainer', category: 'oil-filter',
        sectionIds: ['oil-filter', 'periodic-inspections'],
        action: 'clean', isReplacement: false,
        intervalKm: 6000, intervalMonths: 6, firstMilestoneKm: 750, firstMilestoneMonths: 2,
        followsServiceSchedule: true, requiresConfirmation: true,
        ruleText: 'During scheduled oil services',
        recommendation: 'Clean oil strainer screen during every scheduled engine oil replacement.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Oil & Filters', trackInServiceForm: true,
      },
      {
        id: 'jup-transmission-oil', name: 'Transmission oil', category: 'transmission-cvt',
        sectionIds: ['transmission-cvt', 'oil-filter', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 24000, firstMilestoneKm: 24000, requiresConfirmation: true,
        ruleText: 'Every 24,000 km',
        recommendation: 'Replace final-drive gear/transmission oil every 24,000 km.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Transmission / CVT', trackInServiceForm: true,
      },
      {
        id: 'jup-spark-plug', name: 'Spark plug', category: 'ignition',
        sectionIds: ['ignition', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 12000, intervalMonths: 12, firstMilestoneKm: 12000, firstMilestoneMonths: 12,
        requiresConfirmation: true,
        ruleText: 'Every 12,000 km or 1 year',
        recommendation: 'Replace spark plug every 12,000 km or 12 months, whichever comes first.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Engine & Intake', trackInServiceForm: true,
      },
      {
        id: 'jup-air-filter', name: 'Air cleaner element', category: 'intake-fuel',
        sectionIds: ['intake-fuel', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 12000, firstMilestoneKm: 12000, requiresConfirmation: true,
        ruleText: 'Every 12,000 km',
        recommendation: 'Replace air cleaner element every 12,000 km (sooner in dusty conditions).',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Engine & Intake', trackInServiceForm: true,
      },
      {
        id: 'jup-tappet', name: 'Tappet clearance', category: 'engine',
        sectionIds: ['engine', 'periodic-inspections'],
        action: 'inspect-adjust', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect and adjust valve/tappet clearance at scheduled services.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Engine & Intake', trackInServiceForm: true,
      },
      {
        id: 'jup-cvt-belt', name: 'CVT drive belt', category: 'transmission-cvt',
        sectionIds: ['transmission-cvt', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 24000, firstMilestoneKm: 24000, requiresConfirmation: true,
        ruleText: 'Every 24,000 km',
        recommendation: 'Replace CVT drive belt every 24,000 km (or earlier if cracked or glazed).',
        priority: 'high', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Transmission / CVT', trackInServiceForm: true,
      },
      {
        id: 'jup-cvt-rollers', name: 'CVT rollers', category: 'transmission-cvt',
        sectionIds: ['transmission-cvt', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 24000, firstMilestoneKm: 24000, requiresConfirmation: true,
        ruleText: 'Every 24,000 km',
        recommendation: 'Replace CVT variator rollers every 24,000 km.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Transmission / CVT', trackInServiceForm: true,
      },
      {
        id: 'jup-clutch-shoe', name: 'Clutch shoe', category: 'transmission-cvt',
        sectionIds: ['transmission-cvt', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalKm: 24000, firstMilestoneKm: 24000, conditionBased: true, requiresConfirmation: true,
        ruleText: 'Every 24,000 km (inspect wear condition)',
        recommendation: 'Replace clutch shoe every 24,000 km or earlier if juddering/worn down.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Transmission / CVT', trackInServiceForm: true,
      },
      {
        id: 'jup-variator-cover', name: 'Variator cover', category: 'transmission-cvt',
        sectionIds: ['transmission-cvt', 'periodic-inspections'],
        action: 'inspect-clean-lubricate', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect, clean dust from CVT housing/variator cover, and lubricate specified points.',
        priority: 'low', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Transmission / CVT',
      },
      {
        id: 'jup-front-susp', name: 'Front suspension', category: 'suspension-steering',
        sectionIds: ['suspension-steering', 'periodic-inspections'],
        action: 'inspect', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect front fork seals, damping, and play at scheduled services.',
        priority: 'low', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'jup-rear-susp', name: 'Rear suspension', category: 'suspension-steering',
        sectionIds: ['suspension-steering', 'periodic-inspections'],
        action: 'inspect', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect rear shock absorber condition and mounting bushes.',
        priority: 'low', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'jup-evap', name: 'Evaporative emission control system', category: 'intake-fuel',
        sectionIds: ['intake-fuel', 'periodic-inspections'],
        action: 'inspect', isReplacement: false,
        intervalKm: 18000, firstMilestoneKm: 18000,
        ruleText: 'Every 18,000 km',
        recommendation: 'Inspect canister, purge lines, and hoses at 18,000 km.',
        priority: 'low', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Engine & Intake',
      },
      {
        id: 'jup-throttle', name: 'Throttle cable and grip', category: 'cables-controls',
        sectionIds: ['cables-controls', 'periodic-inspections'],
        action: 'inspect-clean-lubricate-adjust', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect cable, clean grip, lubricate, and adjust free play.',
        priority: 'low', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'jup-fuel-hose', name: 'Fuel hose', category: 'intake-fuel',
        sectionIds: ['intake-fuel', 'replacement-intervals'],
        action: 'replace', isReplacement: true,
        intervalMonths: 36, firstMilestoneMonths: 36, requiresConfirmation: true,
        ruleText: 'Every 3 years (36 months)',
        recommendation: 'Replace fuel hose every 3 years regardless of low odometer reading.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Engine & Intake', trackInServiceForm: true,
      },
      {
        id: 'jup-tyres', name: 'Front and rear tyres', category: 'tyres-wheels',
        sectionIds: ['tyres-wheels', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect', isReplacement: false,
        conditionBased: true, followsServiceSchedule: true,
        ruleText: 'Condition-based — inspect and replace when worn',
        recommendation: 'Inspect tread depth, pressure, cracks, and punctures. Never apply an invented fixed replacement km.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Brakes & Tyres',
      },
      {
        id: 'jup-brakes', name: 'Front and rear brakes', category: 'brakes',
        sectionIds: ['brakes', 'periodic-inspections'],
        action: 'inspect-adjust', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect and adjust front and rear brakes according to fitted brake variant (drum vs disc).',
        priority: 'high', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Brakes & Tyres', trackInServiceForm: true,
      },
      {
        id: 'jup-battery', name: 'Battery', category: 'battery-electrical',
        sectionIds: ['battery-electrical', 'periodic-inspections', 'replacement-intervals'],
        action: 'inspect-test', isReplacement: false,
        followsServiceSchedule: true, conditionBased: true,
        ruleText: 'Scheduled services (replace only if worn/failed)',
        recommendation: 'Inspect terminals and test voltage/charge. Replace based on condition.',
        priority: 'medium', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Electrical & Other', trackInServiceForm: true,
      },
      {
        id: 'jup-fasteners', name: 'Fasteners', category: 'cables-controls',
        sectionIds: ['cables-controls', 'periodic-inspections'],
        action: 'inspect-tighten', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled services',
        recommendation: 'Inspect and tighten key chassis and panel fasteners at scheduled services.',
        priority: 'low', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Suspension & Controls',
      },
      {
        id: 'jup-brake-cam', name: 'Brake cam', category: 'brakes',
        sectionIds: ['brakes', 'periodic-inspections'],
        action: 'clean-lubricate', isReplacement: false,
        followsServiceSchedule: true,
        ruleText: 'Scheduled maintenance',
        recommendation: 'Clean dust and lightly lubricate brake cam pivot during scheduled brake maintenance.',
        priority: 'low', sourceRef: JUPITER_110_SOURCE,
        serviceGroup: 'Brakes & Tyres',
      },
    ],
    trackedReplacements: [
      { id: 'tr-jup-ft', componentId: 'jup-front-tyre', name: 'Front tyre', conditionBased: true, notes: 'Condition-based replacement based on tread wear/damage.' },
      { id: 'tr-jup-rt', componentId: 'jup-rear-tyre', name: 'Rear tyre', conditionBased: true, notes: 'Condition-based replacement based on tread wear/damage.' },
      { id: 'tr-jup-brakes', componentId: 'jup-brake-shoes-pads', name: 'Brake shoes / pads', conditionBased: true, notes: 'According to fitted brake variant (drum shoes vs disc pads). Condition-based.' },
      { id: 'tr-jup-oil', componentId: 'jup-engine-oil', name: 'Engine oil', conditionBased: false, intervalKm: 6000, intervalMonths: 6, notes: 'TVS TRU4 SKUUTA, SAE 10W30, API-SL, JASO MB.' },
      { id: 'tr-jup-str', componentId: 'jup-oil-strainer', name: 'Oil strainer (clean)', conditionBased: false, intervalKm: 6000, intervalMonths: 6, notes: 'Cleaned during scheduled oil services.' },
      { id: 'tr-jup-toil', componentId: 'jup-transmission-oil', name: 'Transmission oil', conditionBased: false, intervalKm: 24000, notes: 'Every 24,000 km.' },
      { id: 'tr-jup-sp', componentId: 'jup-spark-plug', name: 'Spark plug', conditionBased: false, intervalKm: 12000, intervalMonths: 12, notes: 'Every 12,000 km or 1 year.' },
      { id: 'tr-jup-af', componentId: 'jup-air-filter', name: 'Air filter', conditionBased: false, intervalKm: 12000, notes: 'Every 12,000 km.' },
      { id: 'tr-jup-belt', componentId: 'jup-cvt-belt', name: 'CVT belt', conditionBased: false, intervalKm: 24000, notes: 'Every 24,000 km.' },
      { id: 'tr-jup-rol', componentId: 'jup-cvt-rollers', name: 'CVT rollers', conditionBased: false, intervalKm: 24000, notes: 'Every 24,000 km.' },
      { id: 'tr-jup-cs', componentId: 'jup-clutch-shoe', name: 'Clutch shoe', conditionBased: true, intervalKm: 24000, notes: 'Every 24,000 km; condition-based wear assessment.' },
      { id: 'tr-jup-bat', componentId: 'jup-battery', name: 'Battery', conditionBased: true, notes: 'Condition-based replacement after voltage/load test.' },
    ],
    recommendations: [
      { title: 'Provisional variant confirmation', detail: 'Verify this scooter is Jupiter 110 (not Jupiter 125) before relying on these intervals.', sourceRef: JUPITER_110_SOURCE },
      { title: 'Engine oil specification (110)', detail: 'TVS TRU4 SKUUTA, SAE 10W30, API-SL, JASO MB.', sourceRef: JUPITER_110_SOURCE },
      { title: 'Fuel hose time rule', detail: 'Replace the fuel hose every 3 years (36 months) even if odometer mileage is low.', sourceRef: JUPITER_110_SOURCE },
      { title: 'CVT system service', detail: 'Drive belt, rollers, clutch shoe, and transmission oil share the 24,000 km milestone on Jupiter 110.', sourceRef: JUPITER_110_SOURCE },
      { title: 'No drive chain', detail: 'Scooters use a CVT belt transmission, never a motorcycle drive chain.', sourceRef: JUPITER_110_SOURCE },
    ],
  },

  // ───────────────────────────────────────────────────────────────────────────
  // SEPARATE PLACEHOLDER — TVS JUPITER 125 (Do NOT apply Jupiter 110 rules)
  // ───────────────────────────────────────────────────────────────────────────
  {
    id: 'tvs-jupiter-125',
    manufacturer: 'TVS Motor Company',
    model: 'TVS Jupiter',
    modelYear: 'Verify year',
    variant: 'Jupiter 125 (Unverified Schedule)',
    category: 'Scooter',
    engineSpec: '124.8 cc',
    fuelType: 'Petrol',
    trackingMethod: 'odometer-km',
    engineOilSpec: 'Verify exact Jupiter 125 manual oil specification',
    manualTitle: 'TVS Owner’s Manual Directory (Confirm Jupiter 125)',
    manualUrl: TVS_MANUAL_DIRECTORY_URL,
    manualDirectoryUrl: TVS_MANUAL_DIRECTORY_URL,
    manualRevision: 'Pending exact model year & variant verification',
    requiresVariantConfirmation: true,
    schedulePendingVerification: true,
    verificationMessage: 'Jupiter 125 schedules are intentionally stored separately from Jupiter 110. Exact model year and variant manual must be verified before activating service intervals.',
    brakeVariants: ['Drum', 'Disc'],
    hasChainSystem: false,
    hasCvtSystem: true,
    matchKeywords: ['jupiter 125', 'jupiter125'],
    milestones: [],
    components: [],
    trackedReplacements: [
      { id: 'tr-j125-ft', componentId: 'jup-front-tyre', name: 'Front tyre', conditionBased: true, notes: 'Condition-based replacement.' },
      { id: 'tr-j125-rt', componentId: 'jup-rear-tyre', name: 'Rear tyre', conditionBased: true, notes: 'Condition-based replacement.' },
      { id: 'tr-j125-brakes', componentId: 'jup-brake-shoes-pads', name: 'Brake shoes / pads', conditionBased: true, notes: 'According to fitted brake variant.' },
      { id: 'tr-j125-bat', componentId: 'jup-battery', name: 'Battery', conditionBased: true, notes: 'Condition-based replacement.' },
    ],
    recommendations: [
      { title: 'Schedule held pending verification', detail: 'Do not silently apply Jupiter 110 intervals to a Jupiter 125. Look up the exact model-year manual in the TVS directory.', sourceRef: 'TVS Owner’s Manual Directory' },
    ],
  },
];

export const getProfileById = (id?: string): VehicleProfile | undefined =>
  id ? VEHICLE_PROFILES.find(p => p.id === id) : undefined;

/** Automatically match a vehicle's manufacturer/model/variant to a backend profile without mixing 110 & 125. */
export function matchVehicleProfile(manufacturer?: string, model?: string, name?: string): VehicleProfile | undefined {
  const hay = `${manufacturer ?? ''} ${model ?? ''} ${name ?? ''}`.toLowerCase();
  // Check Jupiter 125 before generic Jupiter so 125 NEVER falls back to 110
  if (hay.includes('jupiter') && hay.includes('125')) return getProfileById('tvs-jupiter-125');
  if (hay.includes('jupiter')) return getProfileById('tvs-jupiter-110-2026');
  if (hay.includes('apache') && (hay.includes('160') || hay.includes('4v'))) return getProfileById('tvs-apache-rtr-160-4v-2025');
  return VEHICLE_PROFILES.find(p => p.id !== 'tvs-jupiter-125' && p.matchKeywords.some(k => hay.includes(k)));
}

/** Return the 15 expandable reference sections relevant to a profile (never show chain on Jupiter). */
export function sectionsForProfile(profile: VehicleProfile): MaintenanceSectionMeta[] {
  return MAINTENANCE_SECTIONS.filter(s => {
    if (s.apacheOnly && !profile.hasChainSystem) return false;
    if (s.scooterOnly && !profile.hasCvtSystem) return false;
    return true;
  });
}
