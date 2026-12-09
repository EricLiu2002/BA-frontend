import { csrfHeaders, readCsrfToken } from './csrf';

/** The backend rejected the username/password; it never says which one was wrong. */
export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid username or password');
    this.name = 'InvalidCredentialsError';
  }
}

interface CurrentUser {
  username: string;
}

/** The signed-in username, or null when there is no session. Also makes sure a CSRF token has been issued. */
export async function fetchCurrentUser(): Promise<string | null> {
  const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
  if (response.status === 401) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Could not check the session (HTTP ${response.status})`);
  }
  return ((await response.json()) as CurrentUser).username;
}

/** Any request gets the backend to issue a CSRF token; ask for one if the browser has none yet. */
async function ensureCsrfToken() {
  if (!readCsrfToken()) {
    await fetchCurrentUser().catch(() => null);
  }
}

async function post(path: string, body?: unknown): Promise<Response> {
  await ensureCsrfToken();
  return fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...csrfHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Signs in and returns the signed-in username. Throws {@link InvalidCredentialsError} for wrong credentials. */
export async function signIn(username: string, password: string): Promise<string> {
  const response = await post('/api/auth/login', { username, password });
  if (response.status === 401) {
    throw new InvalidCredentialsError();
  }
  if (!response.ok) {
    throw new Error(`Could not sign in (HTTP ${response.status})`);
  }
  return ((await response.json()) as CurrentUser).username;
}

/** Ends the session on the server. */
export async function signOut(): Promise<void> {
  const response = await post('/api/auth/logout');
  if (!response.ok) {
    throw new Error(`Could not sign out (HTTP ${response.status})`);
  }
}
