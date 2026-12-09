/** Name of the cookie the backend puts its CSRF token in, and of the header it expects it back in. */
export const CSRF_COOKIE = 'XSRF-TOKEN';
export const CSRF_HEADER = 'X-XSRF-TOKEN';

/**
 * The current CSRF token, read fresh each time because the backend replaces it on sign-in and
 * sign-out. Undefined until the backend has issued one.
 */
export function readCsrfToken(): string | undefined {
  for (const part of document.cookie.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === CSRF_COOKIE) {
      return decodeURIComponent(value.join('='));
    }
  }
  return undefined;
}

/** Headers to add to a state-changing request: the CSRF token, when there is one. */
export function csrfHeaders(): Record<string, string> {
  const token = readCsrfToken();
  return token ? { [CSRF_HEADER]: token } : {};
}
