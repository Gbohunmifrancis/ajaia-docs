import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

// The Cloudflare plugin runs the Worker (API + D1) inside the Vite dev server,
// so `npm run dev` is one process with the same runtime as production.
export default defineConfig({
  plugins: [react(), cloudflare()],
});
