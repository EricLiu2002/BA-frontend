import { useQuery } from '@apollo/client';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { MonthPicker } from '../components/MonthPicker';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, Loading, Refreshing } from '../components/Status';
import { SPENDING_ANALYSIS_QUERY, type GroupAnalysis, type SpendingAnalysis } from '../graphql/operations';
import { useSelectedMonth } from '../hooks/useSelectedMonth';
import { formatMinor } from '../lib/money';

/** Heading of the card that combines every cost category. */
export const TOTAL_LABEL = 'Total (all categories)';

/** A short month label for the averaging window, e.g. "2025-11" → "Nov 2025". */
function formatShortMonth(month: string, locale = 'en-US'): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(new Date(year, monthNumber - 1, 1));
}

/** The status line: a red reminder when over the average, otherwise a confirmation. */
function statusOf(group: GroupAnalysis): { text: string; color: string; marker: string } {
  if (group.overAverage) {
    return { text: `Over average by ${formatMinor(group.differenceMinor)}`, color: 'error.main', marker: 'analysis--over' };
  }
  return {
    text: group.differenceMinor === 0 ? 'At average' : 'Under average',
    color: 'success.main',
    marker: 'analysis--within',
  };
}

// The `analysis__*` classes carry no styles; they name the parts for tests.
function GroupCard({ group, label = group.group }: { group: GroupAnalysis; label?: string }) {
  const status = statusOf(group);
  const amountSx = { fontWeight: 700, fontSize: '1.25rem', fontVariantNumeric: 'tabular-nums' } as const;
  return (
    <Card variant="outlined" component="article" aria-label={label} sx={{ p: 2 }}>
      <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
        {label}
      </Typography>
      <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="body2" color="text.secondary">
            Monthly average
          </Typography>
          <Typography className="analysis__average" sx={amountSx}>
            {formatMinor(group.monthlyAverageMinor)}
          </Typography>
        </Box>
        <Box>
          <Typography variant="body2" color="text.secondary">
            This month
          </Typography>
          <Typography
            className={group.overAverage ? 'analysis__current amount--over' : 'analysis__current'}
            sx={{ ...amountSx, color: group.overAverage ? 'error.main' : undefined }}
          >
            {formatMinor(group.currentMonthMinor)}
          </Typography>
        </Box>
      </Box>
      <Typography className={`analysis__status ${status.marker}`} sx={{ mt: 1, color: status.color, fontWeight: 600 }}>
        {status.text}
      </Typography>
    </Card>
  );
}

export function AnalysisPage() {
  const [month, setMonth] = useSelectedMonth();
  const { data, loading, error, refetch } = useQuery<{ spendingAnalysis: SpendingAnalysis }>(SPENDING_ANALYSIS_QUERY, {
    variables: { month },
    // Show cached figures at once but always check the server, so opening the page refreshes it.
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });
  const analysis = data?.spendingAnalysis;

  return (
    <section>
      <PageHeader title="Analysis">
        <MonthPicker month={month} onChange={setMonth} />
        {loading && data && <Refreshing />}
      </PageHeader>

      {loading && !data && <Loading />}
      {error && !loading && <ErrorState message="Could not load the analysis." onRetry={() => void refetch()} />}

      {analysis && !error && (
        <>
          <Typography color="text.secondary" sx={{ mb: 2 }} data-testid="average-window">
            Average of {formatShortMonth(analysis.averageFrom)} – {formatShortMonth(analysis.averageTo)}
          </Typography>
          <Box sx={{ mb: 2 }}>
            <GroupCard group={analysis.total} label={TOTAL_LABEL} />
          </Box>
          <Box
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
            }}
          >
            {analysis.groups.map((group) => (
              <GroupCard key={group.group} group={group} />
            ))}
          </Box>
        </>
      )}
    </section>
  );
}

