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

export function tvsPreset(baseDate = today()): { vehicles: Vehicle[]; reminders: Reminder[] } {
  const vehicles: Vehicle[] = [
    {
      id: 'veh-tvs-jupiter',
      name: 'TVS Jupiter',
      reg: '',
      manufacturer: 'TVS',
      model: 'Jupiter 110',
      type: 'Scooter',
      purchaseDate: '',
      odometer: 0,
      notes: 'Free services: 500–750 km (2m), 2,500–3,000 km (4m), 5,000–6,000 km (8m), 8,500–9,000 km (12m). Thereafter 3,000 km / 4m inspection and 6,000 km / 8m major service.',
    },
    {
      id: 'veh-tvs-apache',
      name: 'TVS Apache RTR 160 4V (2025)',
      reg: '',
      manufacturer: 'TVS',
      model: 'Apache RTR 160 4V (2025)',
      type: 'Motorcycle',
      purchaseDate: '',
      odometer: 0,
      notes: 'Free services: 500–750 km (1m), 2,500–3,000 km (3m), 5,000–6,000 km (6m), 8,500–9,000 km (9m), 11,500–12,000 km (12m). Thereafter 3,000 km / 3m inspection and 6,000 km / 6m major service.',
    },
  ];

  const reminders: Reminder[] = [
    // TVS Jupiter
    {
      id: 'rem-jup-gen', vehicleId: 'veh-tvs-jupiter', typeId: 'service-general-servicing',
      dueDate: addMonths(baseDate, 2), dueKm: 750, everyMonths: 4, everyKm: 3000, status: 'open',
      notes: '1st service 500–750 km (2m), 2nd 2,500–3,000 km (4m), 3rd 5,000–6,000 km (8m), 4th 8,500–9,000 km (12m), then every 3,000 km / 4m. Include brake inspection.',
    },
    {
      id: 'rem-jup-oil', vehicleId: 'veh-tvs-jupiter', typeId: 'service-engine-oil-replacement',
      dueDate: addMonths(baseDate, 8), dueKm: 6000, everyMonths: 8, everyKm: 6000, status: 'open',
      notes: 'Major service & engine oil replacement every 6,000 km / 8 months.',
    },
    {
      id: 'rem-jup-air', vehicleId: 'veh-tvs-jupiter', typeId: 'service-air-filter-replacement',
      dueDate: '', dueKm: 12000, everyMonths: 0, everyKm: 12000, status: 'open',
      notes: 'Replace air filter at 12,000 km.',
    },
    {
      id: 'rem-jup-spark', vehicleId: 'veh-tvs-jupiter', typeId: 'service-spark-plug-replacement',
      dueDate: '', dueKm: 12000, everyMonths: 0, everyKm: 12000, status: 'open',
      notes: 'Replace spark plug at 12,000 km.',
    },
    {
      id: 'rem-jup-trans', vehicleId: 'veh-tvs-jupiter', typeId: 'service-transmission-oil',
      dueDate: '', dueKm: 24000, everyMonths: 0, everyKm: 24000, status: 'open',
      notes: 'Replace transmission oil every 24,000 km.',
    },
    {
      id: 'rem-jup-cvt', vehicleId: 'veh-tvs-jupiter', typeId: 'service-drive-belt-cvt',
      dueDate: '', dueKm: 24000, everyMonths: 0, everyKm: 24000, status: 'open',
      notes: 'Inspect/replace drive belt & CVT every 24,000 km.',
    },
    {
      id: 'rem-jup-weekly', vehicleId: 'veh-tvs-jupiter', typeId: 'service-tyre-pressure-safety-check',
      dueDate: addDays(baseDate, 7), dueKm: 0, everyDays: 7, everyMonths: 0, everyKm: 0, status: 'open',
      notes: 'Weekly routine: Check tyre pressure, brakes and lights.',
    },
    {
      id: 'rem-jup-monthly', vehicleId: 'veh-tvs-jupiter', typeId: 'service-battery-replacement',
      dueDate: addMonths(baseDate, 1), dueKm: 0, everyMonths: 1, everyKm: 0, status: 'open',
      notes: 'Monthly routine: Check engine oil level and battery.',
    },

    // TVS Apache RTR 160 4V (2025)
    {
      id: 'rem-apa-chain', vehicleId: 'veh-tvs-apache', typeId: 'service-chain-cleaning-lubrication',
      dueDate: '', dueKm: 500, everyMonths: 0, everyKm: 500, status: 'open',
      notes: 'Clean and lubricate chain every 500 km.',
    },
    {
      id: 'rem-apa-gen', vehicleId: 'veh-tvs-apache', typeId: 'service-general-servicing',
      dueDate: addMonths(baseDate, 1), dueKm: 750, everyMonths: 3, everyKm: 3000, status: 'open',
      notes: '1st service 500–750 km (1m), 2nd 2,500–3,000 km (3m), 3rd 5,000–6,000 km (6m), 4th 8,500–9,000 km (9m), 5th 11,500–12,000 km (12m), then every 3,000 km / 3m. Include brake inspection.',
    },
    {
      id: 'rem-apa-oil', vehicleId: 'veh-tvs-apache', typeId: 'service-engine-oil-replacement',
      dueDate: addMonths(baseDate, 6), dueKm: 6000, everyMonths: 6, everyKm: 6000, status: 'open',
      notes: 'Major service & engine oil (combined with transmission oil) every 6,000 km / 6 months.',
    },
    {
      id: 'rem-apa-air', vehicleId: 'veh-tvs-apache', typeId: 'service-air-filter-replacement',
      dueDate: '', dueKm: 12000, everyMonths: 0, everyKm: 12000, status: 'open',
      notes: 'Replace air filter at 12,000 km.',
    },
    {
      id: 'rem-apa-spark', vehicleId: 'veh-tvs-apache', typeId: 'service-spark-plug-replacement',
      dueDate: '', dueKm: 12000, everyMonths: 0, everyKm: 12000, status: 'open',
      notes: 'Replace spark plug at 12,000 km.',
    },
    {
      id: 'rem-apa-weekly', vehicleId: 'veh-tvs-apache', typeId: 'service-tyre-pressure-safety-check',
      dueDate: addDays(baseDate, 7), dueKm: 0, everyDays: 7, everyMonths: 0, everyKm: 0, status: 'open',
      notes: 'Weekly routine: Check tyre pressure, brakes and lights.',
    },
    {
      id: 'rem-apa-monthly', vehicleId: 'veh-tvs-apache', typeId: 'service-battery-replacement',
      dueDate: addMonths(baseDate, 1), dueKm: 0, everyMonths: 1, everyKm: 0, status: 'open',
      notes: 'Monthly routine: Check engine oil level and battery.',
    },
  ];

  return { vehicles, reminders };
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
