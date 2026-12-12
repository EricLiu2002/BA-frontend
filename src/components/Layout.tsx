import { useApolloClient } from '@apollo/client';
import { NavLink, Outlet } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { useAuth } from '../auth/AuthProvider';

/** NavLink adds `.active` (and `aria-current="page"`) to the current page's link. */
const navLinkSx = {
  color: 'text.secondary',
  borderRadius: 0,
  borderBottom: 2,
  borderColor: 'transparent',
  '&.active': { color: 'text.primary', borderColor: 'primary.main' },
} as const;

export function Layout() {
  const client = useApolloClient();
  const { username, logout } = useAuth();

  return (
    <>
      <AppBar position="static" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Toolbar sx={{ gap: { xs: 1, sm: 4 }, flexWrap: 'wrap' }}>
          <Typography component="span" variant="h6" sx={{ fontWeight: 700 }}>
            BookingApp
          </Typography>
          <Box component="nav" aria-label="Main" sx={{ display: 'flex', gap: 1 }}>
            {/* Refetches the Dashboard if it's already open; opening it from elsewhere refreshes on mount.
                A failed refetch is shown by the page's own error state, so the promise is not awaited. */}
            <Button
              component={NavLink}
              to="/"
              end
              onClick={() => void client.refetchQueries({ include: ['Dashboard'] }).catch(() => {})}
              sx={navLinkSx}
            >
              Dashboard
            </Button>
            <Button component={NavLink} to="/transactions" end sx={navLinkSx}>
              Transactions
            </Button>
            <Button component={NavLink} to="/transactions/new" sx={navLinkSx}>
              Add
            </Button>
            <Button component={NavLink} to="/import" sx={navLinkSx}>
              Import
            </Button>
             <Button component={NavLink} to="/analysis" sx={navLinkSx}>
              Analysis
            </Button>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 'auto' }}>
            <Typography variant="body2" color="text.secondary" data-testid="signed-in-user">
              {username}
            </Typography>
            {/* Signing out sends the user to the Login page via RequireAuth. */}
            <Button variant="outlined" size="small" onClick={() => void logout().catch(() => {})}>
              Log out
            </Button>
          </Box>
        </Toolbar>
      </AppBar>
      <Container component="main" maxWidth="lg" sx={{ py: 3 }}>
        <Outlet />
      </Container>
    </>
  );
}
