import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { currentMonth, isValidMonth } from '../lib/month';

/**
 * The month shown by a page, kept in the `?month=YYYY-MM` query parameter so it
 * survives reloads. Defaults to the current local month.
 */
export function useSelectedMonth(): [string, (month: string) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const param = searchParams.get('month');
  const month = isValidMonth(param) ? param : currentMonth();

  const setMonth = useCallback(
    (next: string) => {
      setSearchParams((previous) => {
        const params = new URLSearchParams(previous);
        params.set('month', next);
        return params;
      });
    },
    [setSearchParams],
  );

  return [month, setMonth];
}
