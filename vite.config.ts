/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Read VITE_* variables from the repo-root .env shared with the backend.
  envDir: '..',
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      // The backend listens on the loopback interface only.
      '/graphql': 'http://127.0.0.1:8080',
      // Sign-in endpoints and GraphiQL, kept same-origin so the session cookie applies.
      '/api': 'http://127.0.0.1:8080',
      '/graphiql': 'http://127.0.0.1:8080',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
});