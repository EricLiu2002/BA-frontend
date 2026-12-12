import type { ReactNode } from 'react';
import { Navigate, useLocation, type Location } from 'react-router-dom';
import { Loading } from '../components/Status';
import { useAuth } from './AuthProvider';

/** Router state the Login page reads to return the user to where they were going. */
export interface LoginState {
  from?: Pick<Location, 'pathname' | 'search'>;
}

/** Shows its children only to a signed-in user; anyone else is sent to the Login page. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <Loading />;
  }
  if (status === 'anonymous') {
    const state: LoginState = { from: { pathname: location.pathname, search: location.search } };
    return <Navigate to="/login" replace state={state} />;
  }
  return <>{children}</>;
}
