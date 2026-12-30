import { addDays, addMonths, today } from './dates';
import type { Activity, Category, CategoryKind, Data, Reminder, Vehicle } from './types';
import { emptyData } from './types';

const TASKS: [string, string, string[]][] = [
  ['cooking', 'Cooking', ['Cooking', 'Meal preparation', 'Grocery shopping']],
  ['cleaning', 'Cleaning', ['Dishwashing', 'Home cleaning', 'Bathroom cleaning', 'Kitchen cleaning', 'Dusting', 'Floor cleaning']],
  ['laundry', 'Laundry', ['Laundry washing', 'Laundry drying', 'Ironing', 'Folding clothes']],
  ['care', 'Personal Care', ['Oil shower', 'Personal grooming', 'Other personal routines']],
  ['other', 'Other', ['Shoe cleaning', 'Custom activities']],
];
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

export function seedData(): Data {
  const categories: Category[] = [];
  const activities: Activity[] = [];
  TASKS.forEach(([key, name, acts], order) => {
    categories.push({ id: `task-${key}`, kind: 'task', name, order });
    acts.forEach(a => activities.push({ id: `act-${slug(a)}`, categoryId: `task-${key}`, name: a }));
  });
  for (const [kind, names] of Object.entries(LISTS)) {
    names.forEach((name, order) => categories.push({ id: `${kind}-${slug(name)}`, kind: kind as CategoryKind, name, order }));
  }
  const { vehicles, reminders } = tvsPreset();
  return { ...emptyData(), categories, activities, vehicles, reminders };
}
