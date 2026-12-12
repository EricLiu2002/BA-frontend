import { Link } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';

export function Loading() {
  return (
    <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 2 }}>
      <CircularProgress size={20} aria-hidden />
      <Typography>Loading…</Typography>
    </Box>
  );
}

/** A small note beside content that is already shown, while newer figures load. */
export function Refreshing() {
  return (
    <Typography
      role="status"
      variant="body2"
      color="text.secondary"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}
    >
      <CircularProgress size={14} aria-hidden />
      Refreshing…
    </Typography>
  );
}

interface ErrorStateProps {
  message?: string;
  onRetry: () => void;
}

export function ErrorState({ message = 'Something went wrong while loading data.', onRetry }: ErrorStateProps) {
  return (
    <Alert
      severity="error"
      action={
        <Button color="inherit" size="small" onClick={onRetry}>
          Retry
        </Button>
      }
    >
      {message}
    </Alert>
  );
}

interface EmptyStateProps {
  message: string;
  showAddLink?: boolean;
}

export function EmptyState({ message, showAddLink = false }: EmptyStateProps) {
  return (
    <Paper variant="outlined" sx={{ p: 2, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
      <Typography>{message}</Typography>
      {showAddLink && (
        <Button component={Link} to="/transactions/new" variant="outlined">
          Add a transaction
        </Button>
      )}
    </Paper>
  );
}
