/** Pie chart helpers shared by the monthly and yearly Dashboard charts. */

import type { CategoryTotal, TransactionType } from '../graphql/operations';

export const SLICE_COLORS = [
  '#2563eb',
  '#16a34a',
  '#f59e0b',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#65a30d',
  '#ea580c',
  '#475569',
  '#ca8a04',
  '#0d9488',
];

export interface CategoryAmount {
  id: string;
  name: string;
  value: number;
}

/** Categories sharing a name prefix, e.g. "EN" for "EN - Sports" and "EN - Lottery". */
export interface Group {
  key: string;
  label: string;
  value: number;
  categories: CategoryAmount[];
}

/** The text before the first " - ", or the whole name when there is none. */
export function groupKeyOf(name: string): string {
  return name.split(' - ', 1)[0];
}

/**
 * Combines one type's category totals into groups by name prefix. Groups are ordered by
 * amount (largest first, then key); their categories by amount, then name.
 */
export function groupByPrefix(byCategory: CategoryTotal[], type: TransactionType): Group[] {
  const groups = new Map<string, Group>();
  for (const total of byCategory) {
    if (total.type !== type) {
      continue;
    }
    const key = groupKeyOf(total.category.name);
    let group = groups.get(key);
    if (!group) {
      group = { key, label: key, value: 0, categories: [] };
      groups.set(key, group);
    }
    group.value += total.totalMinor;
    group.categories.push({ id: total.category.id, name: total.category.name, value: total.totalMinor });
  }
  const byAmountThen = <T extends { value: number }>(name: (item: T) => string) => (a: T, b: T) =>
    b.value - a.value || name(a).localeCompare(name(b));
  for (const group of groups.values()) {
    group.categories.sort(byAmountThen((category) => category.name));
  }
  return [...groups.values()].sort(byAmountThen((group) => group.key));
}

/**
 * One group per category, for charts that aren't grouped by prefix (earnings). Keyed by
 * category id and labelled with the full name; ordered by amount, then name.
 */
export function oneGroupPerCategory(byCategory: CategoryTotal[], type: TransactionType): Group[] {
  return byCategory
    .filter((total) => total.type === type)
    .map((total) => {
      const category = { id: total.category.id, name: total.category.name, value: total.totalMinor };
      return { key: category.id, label: category.name, value: category.value, categories: [category] };
    })
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

/**
 * Assigns colours by the order of the yearly groups (largest first), so a group keeps the
 * same colour in both charts and while stepping through the months of a year. Every group
 * in a month also appears in its year, so the map covers both charts.
 */
export function colorsByGroup(yearGroups: { key: string }[]): Map<string, string> {
  return new Map(yearGroups.map((group, index) => [group.key, SLICE_COLORS[index % SLICE_COLORS.length]]));
}

/** True when the slice is under 5% of the total; such slices get no label on the pie. */
export function isSmallShare(value: number, total: number): boolean {
  return BigInt(value) * 20n < BigInt(total);
}
