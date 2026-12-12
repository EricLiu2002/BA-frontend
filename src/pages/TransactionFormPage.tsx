import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApolloError, useMutation, useQuery } from '@apollo/client';
import { Link, useNavigate } from 'react-router-dom';
import dayjs, { type Dayjs } from 'dayjs';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormLabel from '@mui/material/FormLabel';
import MuiLink from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { PageHeader } from '../components/PageHeader';
import { ErrorState, Loading } from '../components/Status';
import {
  CATEGORIES_QUERY,
  CREATE_TRANSACTION,
  LEDGER_QUERIES,
  TRANSACTION_QUERY,
  UPDATE_TRANSACTION,
  type Category,
  type Transaction,
  type TransactionInput,
  type TransactionType,
} from '../graphql/operations';
import { formatMinor, minorToMajorInput, parseMajorToMinor } from '../lib/money';
import { today } from '../lib/month';

type Field = 'type' | 'amountMinor' | 'date' | 'categoryId' | 'note';
type FieldErrors = Partial<Record<Field, string>>;

const NOTE_MAX_LENGTH = 500;

interface FormState {
  type: TransactionType;
  amount: string;
  date: string;
  categoryId: string;
  note: string;
}

function emptyForm(): FormState {
  return { type: 'COST', amount: '', date: today(), categoryId: '', note: '' };
}

function fromTransaction(transaction: Transaction): FormState {
  return {
    type: transaction.type,
    amount: minorToMajorInput(transaction.amountMinor),
    date: transaction.date,
    categoryId: transaction.category.id,
    note: transaction.note ?? '',
  };
}

function validate(form: FormState): { errors: FieldErrors; input?: TransactionInput } {
  const errors: FieldErrors = {};
  const amount = parseMajorToMinor(form.amount);
  if (!amount.ok) errors.amountMinor = amount.error;
  if (!form.date) errors.date = 'Choose a date';
  if (!form.categoryId) errors.categoryId = 'Choose a category';
  if (form.note.length > NOTE_MAX_LENGTH) errors.note = `Keep the note under ${NOTE_MAX_LENGTH} characters`;
  if (Object.keys(errors).length > 0 || !amount.ok) {
    return { errors };
  }
  return {
    errors,
    input: {
      type: form.type,
      amountMinor: amount.minor,
      date: form.date,
      categoryId: form.categoryId,
      note: form.note.trim() === '' ? null : form.note,
    },
  };
}

/** Splits a GraphQL failure into per-field messages (via extensions.field) and a general message. */
function serverErrors(error: unknown): { fields: FieldErrors; general?: string } {
  if (!(error instanceof ApolloError)) {
    return { fields: {}, general: 'Could not save the transaction. Please try again.' };
  }
  const fields: FieldErrors = {};
  const other: string[] = [];
  for (const graphQLError of error.graphQLErrors) {
    const field = graphQLError.extensions?.field as Field | undefined;
    if (field) {
      fields[field] = graphQLError.message.replace(new RegExp(`^${field}: `), '');
    } else {
      other.push(graphQLError.message);
    }
  }
  if (error.networkError) other.push('Could not reach the server.');
  return { fields, general: other.length > 0 ? other.join(' ') : undefined };
}

/** What was just added, shown as a confirmation while the form waits for the next entry. */
interface SavedEntry {
  amountMinor: number;
  categoryName: string;
  date: string;
  type: TransactionType;
}

interface TransactionFormPageProps {
  /** Present when editing an existing transaction. */
  id?: string;
}

export function TransactionFormPage({ id }: TransactionFormPageProps) {
  const isEdit = id !== undefined;
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [generalError, setGeneralError] = useState<string>();
  const [saved, setSaved] = useState<SavedEntry>();
  const amountRef = useRef<HTMLInputElement>(null);
  /** The picker's last value, which may be an unfinished (invalid) date. */
  const lastDate = useRef<Dayjs | null>(null);

  const categoriesQuery = useQuery<{ categories: Category[] }>(CATEGORIES_QUERY);
  const transactionQuery = useQuery<{ transaction: Transaction | null }>(TRANSACTION_QUERY, {
    variables: { id },
    skip: !isEdit,
  });
  const [createTransaction, createState] = useMutation(CREATE_TRANSACTION, { refetchQueries: LEDGER_QUERIES });
  const [updateTransaction, updateState] = useMutation(UPDATE_TRANSACTION, { refetchQueries: LEDGER_QUERIES });
  const saving = createState.loading || updateState.loading;

  const loaded = transactionQuery.data?.transaction;
  useEffect(() => {
    if (loaded) setForm(fromTransaction(loaded));
  }, [loaded]);

  // After an add, the form is reset for the next entry; put the cursor back on the amount.
  useEffect(() => {
    if (saved) amountRef.current?.focus();
  }, [saved]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setSaved(undefined);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const { errors: clientErrors, input } = validate(form);
    setErrors(clientErrors);
    setGeneralError(undefined);
    setSaved(undefined);
    if (!input) return;

    try {
      if (isEdit) {
        await updateTransaction({ variables: { id, input } });
        navigate(`/transactions?month=${input.date.slice(0, 7)}&type=${input.type}`);
        return;
      }
      await createTransaction({ variables: { input } });
      // Stay on Add, keeping the date and type, so several entries can be recorded in a row.
      const category = categoriesQuery.data?.categories.find((candidate) => candidate.id === input.categoryId);
      setForm({ ...emptyForm(), date: input.date, type: input.type });
      setSaved({ amountMinor: input.amountMinor, categoryName: category?.name ?? '', date: input.date, type: input.type });
    } catch (error) {
      const { fields, general } = serverErrors(error);
      setErrors(fields);
      setGeneralError(general);
    }
  };

  if (categoriesQuery.loading || transactionQuery.loading) return <Loading />;
  if (categoriesQuery.error || transactionQuery.error) {
    return (
      <ErrorState
        message="Could not load the form."
        onRetry={() => {
          void categoriesQuery.refetch();
          if (isEdit) void transactionQuery.refetch();
        }}
      />
    );
  }
  if (isEdit && !loaded) {
    return <Typography sx={{ py: 2 }}>Transaction not found.</Typography>;
  }

  const categories = categoriesQuery.data?.categories ?? [];

  return (
    <section>
      <PageHeader title={isEdit ? 'Edit transaction' : 'Add transaction'} />

      <Paper
        component="form"
        variant="outlined"
        onSubmit={(event: FormEvent) => void onSubmit(event)}
        noValidate
        sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, maxWidth: 480, p: 2.5 }}
      >
        {saved && (
          <Alert severity="success" role="status">
            Saved {formatMinor(saved.amountMinor)} {saved.categoryName} on {saved.date}.{' '}
            <MuiLink component={Link} to={`/transactions?month=${saved.date.slice(0, 7)}&type=${saved.type}`}>
              View in list
            </MuiLink>
          </Alert>
        )}
        {generalError && <Alert severity="error">{generalError}</Alert>}

        <FormControl component="fieldset">
          <FormLabel component="legend" sx={{ fontWeight: 600, color: 'text.primary', mb: 0.5 }}>
            Type
          </FormLabel>
          <RadioGroup row name="type" value={form.type} onChange={(_, value) => update('type', value as TransactionType)}>
            {(['COST', 'EARNING'] as const).map((type) => (
              <FormControlLabel
                key={type}
                value={type}
                control={<Radio size="small" />}
                label={type === 'COST' ? 'Cost' : 'Earning'}
                sx={{
                  m: 0,
                  mr: 1,
                  pr: 1.5,
                  border: 1,
                  borderRadius: 4,
                  borderColor: form.type === type ? 'primary.main' : 'divider',
                }}
              />
            ))}
          </RadioGroup>
        </FormControl>

        <TextField
          id="amount"
          label="Amount"
          inputRef={amountRef}
          placeholder="0.00"
          value={form.amount}
          onChange={(event) => update('amount', event.target.value)}
          {...fieldError(errors.amountMinor)}
          slotProps={{
            htmlInput: { inputMode: 'decimal', autoComplete: 'off', ...describedBy('amount', errors.amountMinor) },
            formHelperText: { id: 'amount-error' },
            inputLabel: { shrink: true },
          }}
        />

        <DatePicker
          label="Date"
          format="YYYY-MM-DD"
          value={pickerValue(form.date, lastDate.current)}
          onChange={(value) => {
            lastDate.current = value;
            update('date', value?.isValid() ? value.format('YYYY-MM-DD') : '');
          }}
          slotProps={{
            textField: {
              id: 'date',
              ...fieldError(errors.date),
              slotProps: { formHelperText: { id: 'date-error' }, htmlInput: describedBy('date', errors.date) },
            },
          }}
        />

        <TextField
          id="category"
          label="Category"
          select
          value={form.categoryId}
          onChange={(event) => update('categoryId', event.target.value)}
          {...fieldError(errors.categoryId)}
          slotProps={{
            select: { native: true },
            htmlInput: describedBy('category', errors.categoryId),
            formHelperText: { id: 'category-error' },
            inputLabel: { shrink: true },
          }}
        >
          <option value="">Choose a category…</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </TextField>

        <TextField
          id="note"
          label="Note (optional)"
          multiline
          rows={3}
          value={form.note}
          onChange={(event) => update('note', event.target.value)}
          {...fieldError(errors.note)}
          slotProps={{
            htmlInput: describedBy('note', errors.note),
            formHelperText: { id: 'note-error' },
          }}
        />

        <Stack direction="row" spacing={1.5}>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
          <Button variant="outlined" onClick={() => navigate(-1)}>
            Cancel
          </Button>
        </Stack>
      </Paper>
    </section>
  );
}

/** A field's error state and message, shown as its helper text. */
function fieldError(error: string | undefined) {
  return { error: Boolean(error), helperText: error };
}

/** Points the input at its `<id>-error` message while there is one. */
function describedBy(id: string, error: string | undefined) {
  return { 'aria-describedby': error ? `${id}-error` : undefined };
}

/**
 * The picker's value for the form's date. While the user is part-way through typing, the form holds ''
 * but the picker must keep its own unfinished value, or the typed sections would be cleared.
 */
function pickerValue(date: string, last: Dayjs | null): Dayjs | null {
  if (last && (last.isValid() ? last.format('YYYY-MM-DD') : '') === date) {
    return last;
  }
  return date ? dayjs(date) : null;
}
