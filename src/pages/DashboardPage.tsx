import { useState, type ReactNode } from 'react';
import { useQuery } from '@apollo/client';
import { PieChart, pieClasses } from '@mui/x-charts/PieChart';
import { LineChart } from '@mui/x-charts/LineChart';
import { ChartsReferenceLine } from '@mui/x-charts/ChartsReferenceLine';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { MonthPicker } from '../components/MonthPicker';
import { PageHeader } from '../components/PageHeader';
import { EmptyState, ErrorState, Loading, Refreshing } from '../components/Status';
import {
  DASHBOARD_QUERY,
  type Dashboard,
  type MonthBalance,
  type TransactionType,
  type YearSummary,
} from '../graphql/operations';
import { useSelectedMonth } from '../hooks/useSelectedMonth';
import {
  SLICE_COLORS,
  colorsByGroup,
  groupByPrefix,
  isSmallShare,
  oneGroupPerCategory,
  type Group,
} from '../lib/chart';
import { monthlyBalancePoints, symmetricBound } from '../lib/balanceChart';
import { CURRENCY, formatMinor, formatShare } from '../lib/money';
import { currentMonth, formatMonthLabel } from '../lib/month';

interface TotalsProps {
  /** The period, used to name the group, e.g. "October 2026 totals". */
  label: string;
  incomeMinor: number;
  outcomeMinor: number;
  balanceMinor: number;
  /** Smaller cards that fit three across inside a chart panel. */
  compact?: boolean;
  balanceTestId?: string;
}

interface TotalCardProps {
  label: string;
  amountMinor: number;
  color?: string;
  compact?: boolean;
  /** Names what the value is, e.g. `amount--negative` for a balance below zero. */
  marker?: string;
  testId?: string;
}

// The `total-card` and `total-card__value` classes carry no styles; they name the parts for tests.
function TotalCard({ label, amountMinor, color, compact, marker, testId }: TotalCardProps) {
  return (
    <Card variant="outlined" className="total-card" sx={{ flex: '1 1 0', minWidth: 0, p: compact ? 1 : 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ fontSize: compact ? '0.8rem' : undefined }}>
        {label}
      </Typography>
      <Typography
        className={marker ? `total-card__value ${marker}` : 'total-card__value'}
        data-testid={testId}
        sx={{
          color,
          fontWeight: 700,
          fontSize: compact ? '1.1rem' : '1.5rem',
          fontVariantNumeric: 'tabular-nums',
          overflowWrap: 'anywhere',
        }}
      >
        {formatMinor(amountMinor)}
      </Typography>
    </Card>
  );
}

function Totals({ label, incomeMinor, outcomeMinor, balanceMinor, compact, balanceTestId }: TotalsProps) {
  const negative = balanceMinor < 0;
  return (
    <Stack
      direction="row"
      spacing={compact ? 1 : 2}
      role="group"
      aria-label={`${label} totals`}
      sx={{ alignSelf: 'stretch' }}
    >
      <TotalCard label="Income" amountMinor={incomeMinor} color="success.main" marker="amount--earning" compact={compact} />
      <TotalCard label="Outcome" amountMinor={outcomeMinor} color="error.main" marker="amount--cost" compact={compact} />
      <TotalCard
        label="Balance"
        amountMinor={balanceMinor}
        color={negative ? 'error.main' : undefined}
        marker={negative ? 'amount--negative' : undefined}
        compact={compact}
        testId={balanceTestId}
      />
    </Stack>
  );
}

interface CategoryPieProps {
  heading: string;
  groups: Group[];
  /** The chart's total for the selected type; percentages are shares of this. */
  total: number;
  colors: Map<string, string>;
  emptyMessage: string;
  /** Lists each group's categories beneath it; only cost groups have more than one category. */
  nested: boolean;
  /** Shown under the heading whether or not the chart has slices, e.g. the year's totals. */
  summary?: ReactNode;
  /** Shown at the end of the panel, below the breakdown list or the empty-state message. */
  footer?: ReactNode;
}

/** The width of the share column, so category amounts line up with their group's amount. */
const SHARE_WIDTH = '3.5ch';

// `swatch` carries no styles of its own; it names the colour square for tests.
function Swatch({ color, small, testId }: { color: string; small?: boolean; testId?: string }) {
  const size = small ? '0.5rem' : '0.75rem';
  return (
    <Box
      component="span"
      className="swatch"
      data-testid={testId}
      style={{ background: color }}
      sx={{ width: size, height: size, borderRadius: '2px', flexShrink: 0 }}
    />
  );
}

const amountSx = { ml: 'auto', fontVariantNumeric: 'tabular-nums' } as const;

function CategoryPie({ heading, groups, total, colors, emptyMessage, nested, summary, footer }: CategoryPieProps) {
  const colorOf = (group: Group, index: number) =>
    colors.get(group.key) ?? SLICE_COLORS[index % SLICE_COLORS.length];

  return (
    <Paper
      component="section"
      // `chart` carries no styles; it names the panel for tests.
      className="chart"
      variant="outlined"
      aria-label={heading}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        minWidth: 0,
        // The pie has a fixed 320px width; on phones the panel drops its side padding so it fits
        // at 375px, and clips rather than scrolling the page on anything narrower.
        overflow: 'hidden',
        p: { xs: '0.75rem 0', sm: 2 },
        '& > :not(.MuiChartsWrapper-root)': { px: { xs: 1.5, sm: 0 } },
      }}
    >
      <Typography variant="h6" component="h2" sx={{ alignSelf: 'flex-start', fontSize: '1.1rem', fontWeight: 700 }}>
        {heading}
      </Typography>
      {summary}
      {groups.length === 0 ? (
        <EmptyState message={emptyMessage} />
      ) : (
        <>
          <PieChart
            width={320}
            height={280}
            skipAnimation
            series={[
              {
                outerRadius: 100,
                data: groups.map((group, index) => ({
                  id: group.key,
                  value: group.value,
                  label: group.label,
                  color: colorOf(group, index),
                })),
                // Slices under 5% are too narrow for a label. `arcLabelMinAngle` is in degrees, so it can't express that exactly.
                arcLabel: (item) => (isSmallShare(item.value, total) ? '' : formatShare(item.value, total)),
                valueFormatter: (item) => `${formatMinor(item.value)} (${formatShare(item.value, total)})`,
              },
            ]}
            sx={{
              // The wrapper is `flex: 1` and centres the pie vertically. In a panel with a shorter breakdown
              // list it would grow into the spare height and push the pie down, so the two panels' pies
              // wouldn't line up. Keep it at its own height, with the pie at the top even beside a tall legend.
              flex: '0 0 auto',
              alignItems: 'flex-start',
              [`& .${pieClasses.arcLabel}`]: { fill: '#fff', fontSize: '0.8rem', fontWeight: 600 },
            }}
          />
          <List disablePadding aria-label={`${heading} breakdown`} sx={{ alignSelf: 'stretch' }}>
            {groups.map((group, index) => (
              <ListItem key={group.key} disableGutters sx={{ display: 'block', py: 0.5 }}>
                {/* `breakdown__row` names the group's own row for tests, apart from its categories. */}
                <Box className="breakdown__row" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 600 }}>
                  <Swatch color={colorOf(group, index)} testId="swatch" />
                  <span>{group.label}</span>
                  <Box component="span" sx={amountSx}>
                    {formatMinor(group.value)}
                  </Box>
                  <Box
                    component="span"
                    sx={{ minWidth: SHARE_WIDTH, textAlign: 'right', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatShare(group.value, total)}
                  </Box>
                </Box>
                {nested && (
                  <List
                    disablePadding
                    aria-label={`${group.label} categories`}
                    sx={{ mt: 0.25, pl: 2.5, pr: `calc(${SHARE_WIDTH} + 8px)`, color: 'text.secondary', fontSize: '0.9rem' }}
                  >
                    {group.categories.map((category) => (
                      <ListItem key={category.id} disableGutters disablePadding sx={{ gap: 1, py: 0.125 }}>
                        <Swatch color={colorOf(group, index)} small />
                        <span>{category.name}</span>
                        <Box component="span" sx={amountSx}>
                          {formatMinor(category.value)}
                        </Box>
                      </ListItem>
                    ))}
                  </List>
                )}
              </ListItem>
            ))}
          </List>
        </>
      )}
      {footer}
    </Paper>
  );
}

const MONTH_NAMES = Array.from({ length: 12 }, (_, index) =>
  new Date(2000, index, 1).toLocaleString('en-US', { month: 'long' }),
);
const MONTH_SHORT = MONTH_NAMES.map((name) => name.slice(0, 3));

const compactCurrency = new Intl.NumberFormat('en-US', { style: 'currency', currency: CURRENCY, notation: 'compact' });

const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const;

/**
 * Each month's balance for the year as a line in the first and fourth quadrants: January sits on
 * the vertical axis, zero is the horizontal axis halfway up, and the vertical range is symmetric
 * so deficits always have room below it.
 */
function MonthlyBalanceChart({ year, byMonth }: { year: number; byMonth: MonthBalance[] }) {
  const heading = `Monthly balance ${year}`;
  const points = monthlyBalancePoints(byMonth, year, currentMonth());
  const bound = symmetricBound(points);

  return (
    <Box component="section" aria-label={heading} className="balance-chart" sx={{ alignSelf: 'stretch', minWidth: 0 }}>
      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
        {heading}
      </Typography>
      <LineChart
        height={240}
        skipAnimation
        hideLegend
        margin={{ left: 8, right: 16 }}
        xAxis={[
          {
            scaleType: 'point',
            data: MONTH_SHORT,
            // The zero reference line is the horizontal axis; month labels stay along the bottom edge.
            disableLine: true,
            valueFormatter: (value: string, context) =>
              context.location === 'tick' ? value : MONTH_NAMES[MONTH_SHORT.indexOf(value)],
          },
        ]}
        yAxis={[{ min: -bound, max: bound, valueFormatter: (value: number) => compactCurrency.format(value) }]}
        series={[
          {
            label: 'Balance',
            data: points.map((minor) => (minor === null ? null : minor / 100)),
            connectNulls: false,
            valueFormatter: (_value, { dataIndex }) => {
              const minor = points[dataIndex];
              return minor === null ? null : formatMinor(minor);
            },
          },
        ]}
      >
        <ChartsReferenceLine y={0} lineStyle={{ strokeWidth: 1 }} />
      </LineChart>
      {/* The plotted values for screen readers and tests; the SVG itself is not readable. */}
      <Box component="ul" aria-label={`${heading} values`} sx={visuallyHidden}>
        {points.map((minor, index) =>
          minor === null ? null : <li key={MONTH_NAMES[index]}>{`${MONTH_NAMES[index]}: ${formatMinor(minor)}`}</li>,
        )}
      </Box>
    </Box>
  );
}

export function DashboardPage() {
  const [month, setMonth] = useSelectedMonth();
  const year = Number(month.slice(0, 4));
  const [chartType, setChartType] = useState<TransactionType>('COST');
  const { data, loading, error, refetch } = useQuery<{ dashboard: Dashboard; yearSummary: YearSummary }>(
    DASHBOARD_QUERY,
    {
      variables: { month, year },
      // Show cached figures at once but always check the server, so opening the Dashboard refreshes it.
      fetchPolicy: 'cache-and-network',
      notifyOnNetworkStatusChange: true,
    },
  );

  const dashboard = data?.dashboard;
  const yearSummary = data?.yearSummary;
  const typeWord = chartType === 'COST' ? 'costs' : 'earnings';
  const totalOf = (summary: Dashboard | YearSummary) =>
    chartType === 'COST' ? summary.totalOutcomeMinor : summary.totalIncomeMinor;
  // Costs are combined by category prefix; earnings keep one slice per category.
  const nested = chartType === 'COST';
  const groupsOf = (summary: Dashboard | YearSummary | undefined) =>
    (nested ? groupByPrefix : oneGroupPerCategory)(summary?.byCategory ?? [], chartType);
  const yearGroups = groupsOf(yearSummary);
  const colors = colorsByGroup(yearGroups);

  return (
    <section>
      <PageHeader title="Dashboard">
        <MonthPicker month={month} onChange={setMonth} />
        {loading && data && <Refreshing />}
      </PageHeader>

      {loading && !data && <Loading />}
      {error && !loading && (
        <ErrorState message="Could not load the dashboard." onRetry={() => void refetch()} />
      )}

      {dashboard && yearSummary && !error && (
        <>
          <ToggleButtonGroup
            exclusive
            size="small"
            color="primary"
            aria-label="Chart type"
            value={chartType}
            // Clicking the selected button reports null; keep the current choice.
            onChange={(_, type: TransactionType | null) => type && setChartType(type)}
            sx={{ mb: 2 }}
          >
            <ToggleButton value="COST">Costs</ToggleButton>
            <ToggleButton value="EARNING">Earnings</ToggleButton>
          </ToggleButtonGroup>

          {/* Monthly and yearly charts: side by side when there is room, stacked otherwise. */}
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 2 }}>
            <CategoryPie
              heading={formatMonthLabel(month)}
              groups={groupsOf(dashboard)}
              total={totalOf(dashboard)}
              colors={colors}
              emptyMessage={`No ${typeWord} recorded this month`}
              nested={nested}
              summary={
                <Totals
                  label={formatMonthLabel(month)}
                  incomeMinor={dashboard.totalIncomeMinor}
                  outcomeMinor={dashboard.totalOutcomeMinor}
                  balanceMinor={dashboard.balanceMinor}
                  balanceTestId="balance"
                  compact
                />
              }
              // The monthly breakdown is the shorter one, so the year's balance line fits beneath it.
              footer={<MonthlyBalanceChart year={year} byMonth={yearSummary.byMonth} />}
            />
            <CategoryPie
              heading={String(year)}
              groups={yearGroups}
              total={totalOf(yearSummary)}
              colors={colors}
              emptyMessage={`No ${typeWord} recorded this year`}
              nested={nested}
              summary={
                <Totals
                  label={String(year)}
                  incomeMinor={yearSummary.totalIncomeMinor}
                  outcomeMinor={yearSummary.totalOutcomeMinor}
                  balanceMinor={yearSummary.balanceMinor}
                  compact
                />
              }
            />
          </Box>
        </>
      )}
    </section>
  );
}
