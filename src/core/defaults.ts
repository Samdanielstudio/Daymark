import { today } from './dates';
import type { Activity, Category, CategoryKind, Data, Reminder, Series, Vehicle } from './types';
import { emptyData } from './types';

const TASKS: [string, string, string[], 'household' | 'personal'][] = [
  ['cooking', 'Cooking', ['Cooking', 'Meal preparation', 'Grocery shopping'], 'household'],
  ['cleaning', 'Cleaning', ['Dishwashing', 'Home cleaning', 'Bathroom cleaning', 'Kitchen cleaning', 'Dusting', 'Floor cleaning'], 'household'],
  ['laundry', 'Laundry', ['Laundry washing', 'Laundry drying', 'Ironing', 'Folding clothes'], 'household'],
  ['care', 'Personal Care', ['Oil shower', 'Personal grooming', 'Other personal routines'], 'personal'],
  ['other', 'Other', ['Shoe cleaning', 'Custom activities'], 'household'],
];

export const SMART_HOUSEHOLD_CATS: [string, string][] = [
  ['hh-cooking-food-prep', 'Cooking and Food Preparation'],
  ['hh-laundry', 'Laundry'],
  ['hh-kitchen-cleaning', 'Kitchen Cleaning'],
  ['hh-floor-cleaning', 'Floor Cleaning'],
  ['hh-dusting', 'Dusting'],
  ['hh-general-cleaning', 'General Home Cleaning'],
  ['hh-bathroom-cleaning', 'Bathroom Cleaning'],
  ['hh-bedroom-cleaning', 'Bedroom Cleaning'],
  ['hh-living-room-cleaning', 'Living Room Cleaning'],
  ['hh-dishwashing', 'Dishwashing'],
  ['hh-waste-disposal', 'Waste Disposal'],
  ['hh-grocery-shopping', 'Grocery Shopping'],
  ['hh-home-organisation', 'Home Organisation'],
  ['hh-other', 'Other'],
];

export const SMART_PERSONAL_CATS: [string, string][] = [
  ['pers-health-fitness', 'Health and Fitness'],
  ['pers-personal-care', 'Personal Care'],
  ['pers-finance', 'Finance'],
  ['pers-learning', 'Learning'],
  ['pers-appointments', 'Appointments'],
  ['pers-shopping', 'Shopping'],
  ['pers-other', 'Other'],
];

/** Non-destructively ensure household and personal categories exist without duplicating existing names. */
export function ensureSmartCategories(d: Data): Data {
  const existingTask = d.categories.filter(c => c.kind === 'task');
  const existingIds = new Set(existingTask.map(c => c.id));
  const nextCats = [...d.categories];
  let changed = false;

  // Tag legacy task categories with their group so they appear in Home / Personal cleanly
  const legacyGroup: Record<string, 'household' | 'personal'> = {
    'task-cooking': 'household', 'task-cleaning': 'household', 'task-laundry': 'household',
    'task-care': 'personal', 'task-other': 'household',
  };
  for (let i = 0; i < nextCats.length; i++) {
    const c = nextCats[i];
    if (c.kind === 'task' && !c.group && legacyGroup[c.id]) {
      nextCats[i] = { ...c, group: legacyGroup[c.id] };
      changed = true;
    }
  }

  let order = nextCats.filter(c => c.kind === 'task').length;
  const addIfMissing = (list: [string, string][], group: 'household' | 'personal') => {
    for (const [id, name] of list) {
      if (existingIds.has(id)) continue;
      // Avoid duplicating an already-present category with the exact same name in the same group
      const dupName = nextCats.some(c => c.kind === 'task' && !c.archived && (c.group ?? legacyGroup[c.id] ?? 'household') === group && c.name.toLowerCase() === name.toLowerCase());
      if (dupName) continue;
      nextCats.push({ id, kind: 'task', name, order: order++, group });
      existingIds.add(id);
      changed = true;
    }
  };
  addIfMissing(SMART_HOUSEHOLD_CATS, 'household');
  addIfMissing(SMART_PERSONAL_CATS, 'personal');
  return changed ? { ...d, categories: nextCats } : d;
}
const LISTS: Record<Exclude<CategoryKind, 'task'>, string[]> = {
  type: ['Chore', 'Routine', 'Errand', 'Appointment'],
  expense: ['Groceries', 'Household', 'Utilities', 'Rent', 'Transport', 'Health', 'Dining', 'Shopping', 'Subscriptions', 'Vehicle', 'Other'],
  income: ['Salary', 'Freelance', 'Interest', 'Other income'],
  service: [
    'General servicing', 'Engine oil replacement', 'Brake maintenance', 'Tyre replacement',
    'Battery replacement', 'Air filter replacement', 'Spark plug replacement',
    'Transmission oil', 'Drive belt / CVT', 'Chain cleaning & lubrication',
    'Tyre pressure & safety check', 'Other maintenance', 'Fuel', 'Insurance renewal', 'PUC renewal',
  ],
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function tvsPreset(_baseDate = today()): { vehicles: Vehicle[]; reminders: Reminder[] } {
  const vehicles: Vehicle[] = [
    {
      id: 'veh-tvs-apache',
      name: 'TVS Apache RTR 160 4V',
      reg: '',
      manufacturer: 'TVS Motor Company',
      model: 'Apache RTR 160 4V',
      modelYear: '2025+',
      variant: 'Post-August 2025 OBD II B (USD)',
      type: 'Motorcycle',
      purchaseDate: '2025-08-31',
      odometer: 0,
      profileId: 'tvs-apache-rtr-160-4v-2025',
      variantConfirmed: true,
      notes: 'Engine: 159.7 cc · Oil: TVS TRU4 Fully Synthetic, SAE 10W30, API-SL, JASO MA2.',
    },
    {
      id: 'veh-tvs-jupiter',
      name: 'TVS Jupiter',
      reg: '',
      manufacturer: 'TVS Motor Company',
      model: 'TVS Jupiter',
      modelYear: '2026',
      variant: 'Confirm 110 vs 125',
      type: 'Scooter',
      purchaseDate: '2026-09-27',
      odometer: 0,
      profileId: 'tvs-jupiter-110-2026',
      variantConfirmed: false,
      notes: 'Provisional Jupiter 110 reference (TVS TRU4 SKUUTA, SAE 10W30, API-SL, JASO MB). Confirm exact variant before activating schedule.',
    },
  ];

  // Schedules and component alerts are calculated dynamically by core/maintenance.ts from core/vehicleDb.ts
  return { vehicles, reminders: [] };
}

const DEFAULT_ROUTINES: { id: string; title: string; categoryId: string; freq: Series['rec']['freq']; count?: number }[] = [
  { id: 'task-def-laundry', title: 'Laundry', categoryId: 'task-laundry', freq: 'multi_weekly', count: 2 },
  { id: 'task-def-oil-bath', title: 'Oil Bath', categoryId: 'task-care', freq: 'multi_weekly', count: 2 },
  { id: 'task-def-garbage-disposal', title: 'Garbage Disposal', categoryId: 'hh-waste-disposal', freq: 'multi_weekly', count: 3 },
  { id: 'task-def-dusting-floor', title: 'Dusting and Floor Cleaning', categoryId: 'hh-floor-cleaning', freq: 'multi_weekly', count: 2 },
  { id: 'task-def-kitchen-cleaning', title: 'Kitchen Cleaning', categoryId: 'hh-kitchen-cleaning', freq: 'multi_weekly', count: 3 },
  { id: 'task-def-home-cleaning', title: 'Complete Home Cleaning', categoryId: 'hh-general-cleaning', freq: 'multi_weekly', count: 1 },
  { id: 'task-def-cooking', title: 'Cooking', categoryId: 'task-cooking', freq: 'daily' },
];

/** Non-destructively create default editable recurring routines once (never duplicates). */
export function ensureDefaultRoutines(d: Data): Data {
  const t = today();
  const existingIds = new Set(d.series.map(s => s.id));
  const existingTitles = new Set(d.series.filter(s => s.kind === 'task').map(s => s.title.trim().toLowerCase()));
  const add: Series[] = [];
  for (const r of DEFAULT_ROUTINES) {
    if (existingIds.has(r.id) || existingTitles.has(r.title.toLowerCase())) continue;
    add.push({
      id: r.id,
      kind: 'task',
      title: r.title,
      description: '',
      categoryId: r.categoryId,
      typeId: '',
      priority: 'medium',
      notes: '',
      amount: 0,
      provider: '',
      method: '',
      remind: false,
      remindDays: 0,
      remindTime: '09:00',
      rec: r.freq === 'daily' ? { freq: 'daily' } : { freq: 'multi_weekly', count: r.count, weekdays: [] },
      start: t,
      from: t,
      status: 'active',
      createdAt: new Date().toISOString(),
    });
  }
  return add.length ? { ...d, series: [...d.series, ...add] } : d;
}

export function seedData(): Data {
  const categories: Category[] = [];
  const activities: Activity[] = [];
  TASKS.forEach(([key, name, acts, group], order) => {
    categories.push({ id: `task-${key}`, kind: 'task', name, order, group });
    acts.forEach(a => activities.push({ id: `act-${slug(a)}`, categoryId: `task-${key}`, name: a }));
  });
  for (const [kind, names] of Object.entries(LISTS)) {
    names.forEach((name, order) => categories.push({ id: `${kind}-${slug(name)}`, kind: kind as CategoryKind, name, order }));
  }
  const { vehicles, reminders } = tvsPreset();
  return ensureDefaultRoutines(ensureSmartCategories({ ...emptyData(), categories, activities, vehicles, reminders }));
}
