import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { InvalidCredentialsError } from '../auth/authApi';
import { useAuth } from '../auth/AuthProvider';
import type { LoginState } from '../auth/RequireAuth';
import { Loading } from '../components/Status';

const REQUIRED = 'Required';

export function LoginPage() {
  const { status, notice, login } = useAuth();
  const location = useLocation();
  const from = (location.state as LoginState | null)?.from;

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'loading') {
    return <Loading />;
  }
  if (status === 'signed-in') {
    // Covers both "already signed in" and the moment a sign-in succeeds.
    return <Navigate to={from ? from.pathname + from.search : '/'} replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!username || !password) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      await login(username, password);
    } catch (e) {
      setError(e instanceof InvalidCredentialsError ? e.message : 'Could not sign in. Please try again.');
      setPassword('');
      setSubmitted(false);
      setPending(false);
    }
  }

  const usernameMissing = submitted && !username;
  const passwordMissing = submitted && !password;

  return (
    <Box component="main" sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', px: 2 }}>
      <Paper variant="outlined" sx={{ p: 3, width: '100%', maxWidth: 360 }}>
        <Typography variant="h6" component="p" sx={{ fontWeight: 700 }}>
          BookingApp
        </Typography>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700, mb: 2 }}>
          Sign in
        </Typography>
        <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {notice && !error && <Alert severity="info">{notice}</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Username"
            name="username"
            autoComplete="username"
            autoFocus
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            error={usernameMissing}
            helperText={usernameMissing ? REQUIRED : undefined}
          />
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={passwordMissing}
            helperText={passwordMissing ? REQUIRED : undefined}
          />
          <Button type="submit" variant="contained" disabled={pending}>
            Sign in
          </Button>
        </Box>
      </Paper>
    </Box>
  );
}
