import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from '@apollo/client';
import { onError } from '@apollo/client/link/error';
import { csrfHeaders } from './auth/csrf';

let unauthorizedHandler: (() => void) | undefined;

/** Called whenever the backend answers a GraphQL request with 401 (no session, or it expired). */
export function setUnauthorizedHandler(handler: (() => void) | undefined) {
  unauthorizedHandler = handler;
}

/** Sends the CSRF token the backend requires on every GraphQL request. */
const csrfLink = new ApolloLink((operation, forward) => {
  operation.setContext(({ headers = {} }: { headers?: Record<string, string> }) => ({
    headers: { ...headers, ...csrfHeaders() },
  }));
  return forward(operation);
});

const unauthorizedLink = onError(({ networkError }) => {
  if (networkError && 'statusCode' in networkError && networkError.statusCode === 401) {
    unauthorizedHandler?.();
  }
});

export function createApolloClient() {
  return new ApolloClient({
    link: ApolloLink.from([
      csrfLink,
      unauthorizedLink,
      new HttpLink({
        // Proxied to the backend by the Vite dev server, so the session cookie is same-origin.
        uri: '/graphql',
        credentials: 'same-origin',
        // Looked up per request so tests can stub the global fetch.
        fetch: (input, init) => fetch(input, init),
      }),
    ]),
    cache: new InMemoryCache(),
  });
}

export const apolloClient = createApolloClient();