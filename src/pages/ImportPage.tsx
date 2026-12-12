import { useMemo, useState, type ChangeEvent } from 'react';
import { useLazyQuery, useMutation, type ApolloError } from '@apollo/client';
import { Link } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import MuiLink from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { PageHeader } from '../components/PageHeader';
import { Loading } from '../components/Status';
import {
  IMPORT_TRANSACTIONS,
  PREVIEW_IMPORT,
  type ImportPreview,
  type ImportRow,
  type TransactionInput,
} from '../graphql/operations';
import { decodeCsvFile } from '../lib/decodeCsv';
import { formatMinor } from '../lib/money';

/** The grid renders every row under test, where jsdom has no layout for virtualization to measure. */
const DISABLE_VIRTUALIZATION = import.meta.env.MODE === 'test';

/** Ledger fields that an import can change, dropped from the cache so every month reloads. */
const IMPORTED_FIELDS = ['transactions', 'dashboard', 'yearSummary', 'spendingAnalysis'];

interface Imported {
  count: number;
  /** YYYY-MM of the earliest imported date. */
  month: string;
}

function errorMessage(error: ApolloError | undefined): string | undefined {
  if (!error) {
    return undefined;
  }
  const messages = error.graphQLErrors.map((e) => e.message);
  return messages.length > 0 ? messages.join(' ') : 'The server could not be reached. Try again.';
}

function toInput(row: ImportRow): TransactionInput {
  return {
    type: row.type!,
    amountMinor: row.amountMinor!,
    date: row.date!,
    categoryId: row.category!.id,
    note: row.note,
  };
}

export function ImportPage() {
  const [fileName, setFileName] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const [included, setIncluded] = useState<Set<number>>(new Set());
  const [imported, setImported] = useState<Imported>();

  const [loadPreview, previewState] = useLazyQuery<{ previewImport: ImportPreview }>(PREVIEW_IMPORT, {
    fetchPolicy: 'no-cache',
  });
  const [importTransactions, importState] = useMutation<{ importTransactions: { importedCount: number } }>(
    IMPORT_TRANSACTIONS,
    {
      update(cache) {
        IMPORTED_FIELDS.forEach((fieldName) => cache.evict({ id: 'ROOT_QUERY', fieldName }));
        cache.gc();
      },
    },
  );

  // A new file replaces the previous preview, even while an older one is still loading.
  const preview = fileName && !fileError ? previewState.data?.previewImport : undefined;
  const rows = preview?.rows ?? [];

  const toImport = useMemo(
    () => rows.filter((row) => row.errors.length === 0 && (!row.possibleDuplicate || included.has(row.line))),
    [rows, included],
  );
  const totals = useMemo(
    () =>
      toImport.reduce(
        (sum, row) => (row.type === 'EARNING' ? { ...sum, earnings: sum.earnings + row.amountMinor! } : { ...sum, costs: sum.costs + row.amountMinor! }),
        { costs: 0, earnings: 0 },
      ),
    [toImport],
  );

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so choosing the same file again still fires a change
    if (!file) {
      return;
    }
    setFileName(file.name);
    setIncluded(new Set());
    setImported(undefined);
    importState.reset();
    const decoded = await decodeCsvFile(file);
    if (!decoded.ok) {
      setFileError(decoded.error);
      return;
    }
    setFileError(undefined);
    void loadPreview({ variables: { csv: decoded.text } });
  };

  const toggleIncluded = (line: number, include: boolean) => {
    setIncluded((previous) => {
      const next = new Set(previous);
      if (include) {
        next.add(line);
      } else {
        next.delete(line);
      }
      return next;
    });
  };

  const onImport = async () => {
    try {
      const result = await importTransactions({ variables: { input: toImport.map(toInput) } });
      const earliest = toImport.map((row) => row.date!).sort()[0];
      setImported({ count: result.data?.importTransactions.importedCount ?? toImport.length, month: earliest.slice(0, 7) });
      setFileName(undefined);
      setIncluded(new Set());
    } catch {
      // Shown through importState.error; the preview stays for a retry.
    }
  };

  const columns: GridColDef<ImportRow>[] = [
    { field: 'line', headerName: 'Line', width: 70, type: 'number' },
    { field: 'date', headerName: 'Date', width: 115 },
    {
      field: 'amountMinor',
      headerName: 'Amount',
      type: 'number',
      width: 115,
      valueFormatter: (value: number | null) => (value == null ? '' : formatMinor(value)),
    },
    { field: 'sourceCategory', headerName: 'In file', width: 130 },
    {
      field: 'category',
      headerName: 'Category',
      flex: 1,
      minWidth: 170,
      valueGetter: (_value, row) => row.category?.name ?? '',
    },
    {
      field: 'type',
      headerName: 'Type',
      type: 'singleSelect',
      valueOptions: [
        { value: 'COST', label: 'Cost' },
        { value: 'EARNING', label: 'Earning' },
      ],
      width: 105,
      renderCell: ({ row }) =>
        row.type && (
          <Chip
            size="small"
            variant="outlined"
            label={row.type === 'COST' ? 'Cost' : 'Earning'}
            color={row.type === 'COST' ? 'cost' : 'earning'}
          />
        ),
    },
    { field: 'note', headerName: 'Note', flex: 1, minWidth: 100 },
    {
      field: 'status',
      headerName: 'Status',
      type: 'singleSelect',
      valueOptions: [
        { value: 'invalid', label: 'Invalid' },
        { value: 'duplicate', label: 'Possible duplicate' },
        { value: 'ok', label: 'OK' },
      ],
      flex: 1.5,
      minWidth: 220,
      sortable: false,
      valueGetter: (_value, row) => (row.errors.length > 0 ? 'invalid' : row.possibleDuplicate ? 'duplicate' : 'ok'),
      renderCell: ({ row }) => {
        if (row.errors.length > 0) {
          return (
            <Box sx={{ py: 1 }}>
              <Chip size="small" color="error" label="Invalid" sx={{ mr: 1 }} />
              <Typography component="span" variant="body2" color="error">
                {row.errors.join('; ')}
              </Typography>
            </Box>
          );
        }
        if (row.possibleDuplicate) {
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5 }}>
              <Chip size="small" color="warning" label="Possible duplicate" />
              <FormControlLabel
                sx={{ m: 0 }}
                control={
                  <Checkbox
                    size="small"
                    checked={included.has(row.line)}
                    onChange={(event) => toggleIncluded(row.line, event.target.checked)}
                    slotProps={{ input: { 'aria-label': `Include line ${row.line}` } }}
                  />
                }
                label="Include"
              />
            </Box>
          );
        }
        return <Chip size="small" color="success" variant="outlined" label="OK" />;
      },
    },
  ];

  const canImport = !!preview && preview.invalidCount === 0 && toImport.length > 0 && !importState.loading;

  return (
    <section>
      <PageHeader title="Import transactions" />

      <Paper variant="outlined" sx={{ p: 2.5, mb: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography variant="body2" color="text.secondary">
          Each line: <code>date, amount, category[, note]</code>, separated by commas or tabs, for example{' '}
          <code>2026/9/4, $27.25, 住-日杂</code>. Old Chinese category names are mapped to the current categories.
          Nothing is saved until you click Import.
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Button variant="outlined" component="label">
            Choose CSV file
            <input
              hidden
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              aria-label="CSV file"
              onChange={(event) => void onFile(event)}
            />
          </Button>
          {fileName && <Typography variant="body2">{fileName}</Typography>}
        </Box>
      </Paper>

      {imported && (
        <Alert severity="success" role="status" sx={{ mb: 2 }}>
          Imported {imported.count} {imported.count === 1 ? 'transaction' : 'transactions'}.{' '}
          <MuiLink component={Link} to={`/transactions?month=${imported.month}&type=ALL`}>
            View {imported.month} in the list
          </MuiLink>
        </Alert>
      )}
      {fileError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {fileError}
        </Alert>
      )}
      {fileName && !fileError && previewState.loading && <Loading />}
      {fileName && !fileError && previewState.error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorMessage(previewState.error)}
        </Alert>
      )}

      {preview && (
        <>
          <Box
            role="status"
            aria-label="Import summary"
            sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, mb: 1.5 }}
          >
            <Chip label={`${preview.validCount} valid`} color="success" variant="outlined" />
            <Chip label={`${preview.invalidCount} invalid`} color={preview.invalidCount > 0 ? 'error' : 'default'} variant="outlined" />
            <Chip label={`${preview.duplicateCount} possible duplicates`} color={preview.duplicateCount > 0 ? 'warning' : 'default'} variant="outlined" />
            <Typography variant="body2" sx={{ ml: { sm: 1 } }}>
              To import: {toImport.length} rows · costs {formatMinor(totals.costs)} · earnings {formatMinor(totals.earnings)}
            </Typography>
          </Box>

          {preview.invalidCount > 0 && (
            <Alert severity="warning" sx={{ mb: 1.5 }}>
              Fix the invalid rows in the file and choose it again. Nothing is imported while any row is invalid.
            </Alert>
          )}
          {importState.error && (
            <Alert severity="error" sx={{ mb: 1.5 }}>
              {errorMessage(importState.error)}
            </Alert>
          )}

          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1.5 }}>
            <Button variant="contained" disabled={!canImport} onClick={() => void onImport()}>
              {importState.loading ? 'Importing…' : `Import ${toImport.length} ${toImport.length === 1 ? 'row' : 'rows'}`}
            </Button>
          </Box>

          {/* A fixed height keeps large files virtualized and the headers in view while scrolling. */}
          <Box sx={{ height: 'min(70vh, 640px)' }}>
            <DataGrid
              rows={rows}
              columns={columns}
              getRowId={(row) => row.line}
              getRowHeight={() => 'auto'}
              density="compact"
              disableRowSelectionOnClick
              disableVirtualization={DISABLE_VIRTUALIZATION}
              pagination
              pageSizeOptions={[10, 20, 50]}
              initialState={{
                pagination: { paginationModel: { pageSize: 10 } },                
              }}
            />
          </Box>
        </>
      )}
    </section>
  );
}
