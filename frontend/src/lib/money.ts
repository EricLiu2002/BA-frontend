/**
 * Money helpers. Amounts are integers in minor units (cents / pence); parsing never
 * goes through floating point so 19.99 always becomes exactly 1999.
 */

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

/** JavaScript's largest exactly representable integer; also the server-side cap. */
export const MAX_AMOUNT_MINOR = BigInt(Number.MAX_SAFE_INTEGER);

export const CURRENCY: string = import.meta.env.VITE_CURRENCY || 'USD';

export type ParseResult = { ok: true; minor: number } | { ok: false; error: string };

export function parseMajorToMinor(input: string): ParseResult {
  const value = input.trim();
  if (value === '') {
    return { ok: false, error: 'Enter an amount' };
  }
  if (!AMOUNT_PATTERN.test(value)) {
    return {
      ok: false,
      error: /^\d+\.\d{3,}$/.test(value)
        ? 'Use at most two decimal places'
        : 'Enter a positive number, e.g. 19.99',
    };
  }
  const [whole, fraction = ''] = value.split('.');
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (minor <= 0n) {
    return { ok: false, error: 'Enter an amount greater than 0' };
  }
  if (minor > MAX_AMOUNT_MINOR) {
    return { ok: false, error: 'Amount is too large' };
  }
  return { ok: true, minor: Number(minor) };
}

/** Formats minor units for display, e.g. 1999 → "$19.99", -1500 → "-$15.00". */
export function formatMinor(minor: number, currency: string = CURRENCY, locale = 'en-US'): string {
  // Division is for display only; the result never feeds further arithmetic.
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 100);
}

/**
 * Formats a slice's share of its chart as a whole percentage, rounded half up, e.g.
 * 20000 of 32000 → "63%". A share above 0 but below 0.5% is "<1%". Uses BigInt so the
 * arithmetic stays exact for amounts up to the server-side cap.
 */
export function formatShare(value: number, total: number): string {
  if (value <= 0 || total <= 0) {
    return '0%';
  }
  const part = BigInt(value);
  const whole = BigInt(total);
  if (part * 200n < whole) {
    return '<1%';
  }
  return `${(part * 200n + whole) / (2n * whole)}%`;
}

/** Converts minor units to the plain string used in the amount input, e.g. 1999 → "19.99". */
export function minorToMajorInput(minor: number): string {
  const digits = String(Math.abs(minor)).padStart(3, '0');
  return `${minor < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
