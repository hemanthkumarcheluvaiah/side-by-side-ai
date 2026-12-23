/* Cloudflare Worker entry. Files in public/ are served by Cloudflare without running this code,
   so only the free relay (and unknown addresses) reach it. All relay rules live in relay.js. */
import { handle } from './relay.js';

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname === '/api/chat') return handle(request, env.OPENROUTER_API_KEY);
    return env.ASSETS.fetch(request);
  },
};
