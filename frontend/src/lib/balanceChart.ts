import type { MonthBalance } from '../graphql/operations';

/** The vertical bound, in major units, used when every plotted month is zero (or none is plotted). */
export const FALLBACK_BOUND = 100;

/**
 * The twelve monthly balances to plot, January to December, in minor units. A month is `null`
 * (kept on the axis, but without a point) when it is after `todayMonth` (`YYYY-MM`): every month of
 * a future year, and the months after the current one in the current year. A month the summary
 * doesn't list is plotted at zero.
 */
export function monthlyBalancePoints(byMonth: MonthBalance[], year: number, todayMonth: string): (number | null)[] {
  const todayYear = Number(todayMonth.slice(0, 4));
  const todayIndex = Number(todayMonth.slice(5, 7)) - 1;
  const balances = new Map(byMonth.map((entry) => [Number(entry.month.slice(5, 7)) - 1, entry.balanceMinor]));
  return Array.from({ length: 12 }, (_, index) => {
    if (year > todayYear || (year === todayYear && index > todayIndex)) return null;
    return balances.get(index) ?? 0;
  });
}

/**
 * Half the height of a vertical axis symmetric around zero, in major units: at least the largest
 * absolute value, rounded up to a "nice" step of 1, 2, 2.5 or 5 × 10ⁿ, so the zero line sits in the
 * middle and every point fits. Values are in minor units; nulls are ignored.
 */
export function symmetricBound(valuesMinor: (number | null)[]): number {
  const largest = Math.max(0, ...valuesMinor.map((value) => Math.abs(value ?? 0))) / 100;
  if (largest === 0) return FALLBACK_BOUND;
  const magnitude = 10 ** Math.floor(Math.log10(largest));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * magnitude >= largest) return step * magnitude;
  }
  return 10 * magnitude;
}
