import { createApp } from './app';
import type { Env } from './types';

const api = createApp();

// One Worker serves the API; static assets (the React app) are served by the
// assets binding with SPA fallback — see wrangler.jsonc.
export default {
  fetch: (req, env, ctx) => api.fetch(req, env, ctx),
} satisfies ExportedHandler<Env>;
