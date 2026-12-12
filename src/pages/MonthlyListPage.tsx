import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { Link, useSearchParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Rating from '@mui/material/Rating';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { visuallyHidden } from '../theme';
import { DataGrid, type GridColDef, type GridPaginationModel } from '@mui/x-data-grid';
import { MonthPicker } from '../components/MonthPicker';
import { PageHeader } from '../components/PageHeader';
import { EmptyState, ErrorState, Loading } from '../components/Status';
import {
  DELETE_TRANSACTION,
  LEDGER_QUERIES,
  TRANSACTIONS_QUERY,
  type Transaction,
  type TransactionType,
} from '../graphql/operations';
import { useSelectedMonth } from '../hooks/useSelectedMonth';
import { formatMinor } from '../lib/money';

type Filter = TransactionType | 'ALL';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'COST', label: 'Costs' },
  { value: 'EARNING', label: 'Earnings' },
  { value: 'ALL', label: 'All' },
];

const PAGE_SIZE_OPTIONS = [10,20, 50];

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: 'COST', label: 'Cost' },
  { value: 'EARNING', label: 'Earning' },
];

function parseFilter(value: string | null): Filter {
  return value === 'EARNING' || value === 'ALL' ? value : 'COST';
}

const typeWord = (type: TransactionType) => (type === 'COST' ? 'cost' : 'earning');

/** Costs with no note get a star rating in the Note column. */
const needsRating = (row: Transaction) => row.type === 'COST' && !row.note?.trim();

/** Stars by cost size (amounts are in cents): < $10 → 1, < $100 → 2, < $300 → 3, < $1,000 → 4, ≥ $1,000 → 5. */
function costRating(amountMinor: number): number {
  if (amountMinor < 1_000) return 1;
  if (amountMinor < 10_000) return 2;
  if (amountMinor < 30_000) return 3;
  if (amountMinor < 100_000) return 4;
  return 5;
}

/** The grid renders every row under test, where jsdom has no layout for virtualization to measure. */
const DISABLE_VIRTUALIZATION = import.meta.env.MODE === 'test';

/** The page a list was on, remembered with the month and filter it belongs to. */
interface PageState {
  month: string;
  filter: Filter;
  page: number;
}

export function MonthlyListPage() {
  const [month, setMonth] = useSelectedMonth();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = parseFilter(searchParams.get('type'));

  // A page saved for another month or filter reads as the first page, so changing either starts over.
  const [pageState, setPageState] = useState<PageState>({ month, filter, page: 0 });
  const [pageSize, setPageSize] = useState(50);
  const page = pageState.month === month && pageState.filter === filter ? pageState.page : 0;
  const paginationModel: GridPaginationModel = { page, pageSize };

  const [pendingDelete, setPendingDelete] = useState<Transaction>();

  const { data, loading, error, refetch } = useQuery<{ transactions: Transaction[] }>(TRANSACTIONS_QUERY, {
    variables: { month, type: filter === 'ALL' ? null : filter },
    notifyOnNetworkStatusChange: true,
  });
  const [deleteTransaction, { error: deleteError, loading: deleting }] = useMutation(DELETE_TRANSACTION, {
    refetchQueries: LEDGER_QUERIES,
    awaitRefetchQueries: true,
  });

  const setFilter = (next: Filter) => {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      params.set('type', next);
      return params;
    });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) {
      return;
    }
    try {
      await deleteTransaction({ variables: { id: pendingDelete.id } });
    } catch {
      // Surfaced through deleteError below.
    } finally {
      setPendingDelete(undefined);
    }
  };

  const columns: GridColDef<Transaction>[] = [
    // ISO dates sort correctly as text.
    { field: 'date', headerName: 'Date', width: 120 },
    {
      field: 'category',
      headerName: 'Category',
      flex: 1,
      minWidth: 140,
      valueGetter: (_value, row) => row.category.name,
    },
    {
      // The value is in major units so the column filter takes dollars (45 means $45.00).
      // Dividing the integer amount by 100 keeps sorting exact; the cell shows the formatted amount.
      field: 'amountMinor',
      headerName: 'Amount',
      type: 'number',
      width: 130,
      valueGetter: (_value, row) => row.amountMinor / 100,
      valueFormatter: (_value, row) => formatMinor(row.amountMinor),
      renderCell: ({ row, formattedValue }) => (
        <Box component="span" sx={{ color: row.type === 'COST' ? 'cost.main' : 'earning.main', fontVariantNumeric: 'tabular-nums' }}>
          {formattedValue}
        </Box>
      ),
    },
    {
      field: 'type',
      headerName: 'Type',
      type: 'singleSelect',
      valueOptions: TYPE_OPTIONS,
      width: 110,
      renderCell: ({ row }) => (
          <Chip
              size="small"
              label={row.type === 'COST' ? 'Cost' : 'Earning'}
              color={row.type === 'COST' ? 'cost' : 'earning'}
              variant="outlined"
          />
      ),
    },
    {
      field: 'note',
      headerName: 'Note',
      flex: 1.5,
      minWidth: 120,
      renderCell: ({ row }) =>
        needsRating(row) ? (
          <Box sx={{ display: 'flex', alignItems: 'center', height: '100%' }}>
            <Rating
              size="small"
              name={`rating-${row.id}`}
              value={costRating(row.amountMinor)}
              readOnly
            />
          </Box>
        ) : (
          row.note
        ),
    },
    {
      field: 'actions',
      sortable: false,
      filterable: false,
      hideable: false,
      resizable: false,
      disableColumnMenu: true,
      width: 160,
      renderHeader: () => <Box component="span" sx={visuallyHidden}>Actions</Box>,
      renderCell: ({ row }) => (
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', height: '100%' }}>
          <Button size="small" component={Link} to={`/transactions/${row.id}/edit`}>
            Edit
          </Button>
          <Button size="small" color="error" onClick={() => setPendingDelete(row)}>
            Delete
          </Button>
        </Box>
      ),
    },
  ];

  const transactions = data?.transactions ?? [];

  return (
    <section>
      <PageHeader title="Transactions">
        <MonthPicker month={month} onChange={setMonth} />
      </PageHeader>

      <ToggleButtonGroup
        exclusive
        size="small"
        color="primary"
        aria-label="Transaction type"
        value={filter}
        // Clicking the selected button reports null; keep the current filter.
        onChange={(_, next: Filter | null) => next && setFilter(next)}
        sx={{ mb: 2 }}
      >
        {FILTERS.map(({ value, label }) => (
          <ToggleButton key={value} value={value}>
            {label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {deleteError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Could not delete the transaction. Please try again.
        </Alert>
      )}
      {loading && <Loading />}
      {error && !loading && <ErrorState message="Could not load transactions." onRetry={() => void refetch()} />}

      {data && !loading && transactions.length === 0 && (
        <EmptyState message="No transactions match this month and filter." showAddLink />
      )}

      {data && !loading && transactions.length > 0 && (
        <DataGrid
          rows={transactions}
          columns={columns}
          autoHeight
          disableRowSelectionOnClick
          disableVirtualization={DISABLE_VIRTUALIZATION}
          pagination
          paginationModel={paginationModel}
          onPaginationModelChange={(model) => {
            setPageState({ month, filter, page: model.page });
            setPageSize(model.pageSize);
          }}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          sx={{ bgcolor: 'background.paper' }}
        />
      )}

      <Dialog open={pendingDelete !== undefined} onClose={() => !deleting && setPendingDelete(undefined)}>
        <DialogTitle>Delete transaction?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {pendingDelete &&
              `Delete this ${typeWord(pendingDelete.type)} of ${formatMinor(pendingDelete.amountMinor)}?`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDelete(undefined)} disabled={deleting}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={() => void confirmDelete()} disabled={deleting}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  );
}
