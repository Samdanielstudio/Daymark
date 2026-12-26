import type { Activity, Category, CategoryKind, Data } from './types';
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
    'Battery replacement', 'Air filter replacement', 'Other maintenance', 'Fuel', 'Insurance renewal', 'PUC renewal',
  ],
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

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
  return { ...emptyData(), categories, activities };
}
