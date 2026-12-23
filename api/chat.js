/* Vercel entry for the free shared pool. All rules live in relay.js. */
import { handle } from '../relay.js';

export default {
  fetch(request) { return handle(request, process.env.OPENROUTER_API_KEY); },
};
