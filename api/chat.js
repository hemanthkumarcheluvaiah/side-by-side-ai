/* Vercel entry for the free shared pool. All rules live in functions/api/chat.js. */
import { handle } from '../functions/api/chat.js';

export default {
  fetch(request) { return handle(request, process.env.OPENROUTER_API_KEY); },
};
