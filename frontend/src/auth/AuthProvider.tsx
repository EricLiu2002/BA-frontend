import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApolloClient } from '@apollo/client';
import { setUnauthorizedHandler } from '../apollo';
import { fetchCurrentUser, signIn, signOut } from './authApi';

export const SESSION_EXPIRED = 'Your session has expired. Please sign in again.';

export type AuthStatus = 'loading' | 'anonymous' | 'signed-in';

export interface Auth {
  status: AuthStatus;
  username: string | null;
  /** A message for the Login page, e.g. that the session expired. */
  notice: string | null;
  /** Throws InvalidCredentialsError for wrong credentials. */
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** The backend no longer recognises the session: forget the user and their cached ledger data. */
  expireSession: () => void;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return auth;
}

interface State {
  status: AuthStatus;
  username: string | null;
  notice: string | null;
}

/** Checks for an existing session on start-up and keeps track of who is signed in. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useApolloClient();
  const [state, setState] = useState<State>({ status: 'loading', username: null, notice: null });
  const statusRef = useRef(state.status);
  statusRef.current = state.status;

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((username) => {
        if (active) {
          setState({ status: username ? 'signed-in' : 'anonymous', username, notice: null });
        }
      })
      // An unreachable backend looks like no session; the Login page reports the failure on submit.
      .catch(() => active && setState({ status: 'anonymous', username: null, notice: null }));
    return () => {
      active = false;
    };
  }, []);

  const forget = useCallback(
    (notice: string | null) => {
      setState({ status: 'anonymous', username: null, notice });
      // Nothing from the previous session may be shown again, even through Back.
      void client.clearStore().catch(() => {});
    },
    [client],
  );

  const expireSession = useCallback(() => {
    if (statusRef.current === 'signed-in') {
      forget(SESSION_EXPIRED);
    }
  }, [forget]);

  useEffect(() => {
    setUnauthorizedHandler(expireSession);
    return () => setUnauthorizedHandler(undefined);
  }, [expireSession]);

  const login = useCallback(async (username: string, password: string) => {
    const signedIn = await signIn(username, password);
    setState({ status: 'signed-in', username: signedIn, notice: null });
  }, []);

  const logout = useCallback(async () => {
    try {
      await signOut();
    } finally {
      forget(null);
    }
  }, [forget]);

  const auth = useMemo<Auth>(
    () => ({ ...state, login, logout, expireSession }),
    [state, login, logout, expireSession],
  );

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}
