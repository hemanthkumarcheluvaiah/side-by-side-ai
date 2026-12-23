/* Side by Side AI — free shared pool.
   A tiny relay so visitors can try open models without a key.

   Cost guard: it only ever calls OpenRouter model IDs that end in ":free",
   which are billed at $0, so this endpoint cannot spend money even if the
   account behind OPENROUTER_API_KEY has credits.

   The key lives only in the host's settings (a Secret on the Cloudflare Worker, or an environment variable on Vercel).
   Never put it in this file or anywhere in the repository. */

const UPSTREAM = 'https://openrouter.ai/api/v1/chat/completions';
const FREE_MODEL = /^[\w.~-]+\/[\w.~:-]+:free$/;
/* OpenRouter's own listings (the "openrouter/" maker) include unnamed test models whose terms do not allow
   passing access on to other people, so the pool never uses them. */
const NOT_SHAREABLE = /^openrouter\//;
const MAX_MESSAGES = 24, MAX_CHARS_EACH = 12000, MAX_CHARS_TOTAL = 30000, MAX_OUTPUT_TOKENS = 900;

/* Best-effort limiter. It lives in one server instance's memory, so it slows a
   single abuser down but is not a hard guarantee. The hard ceiling is
   OpenRouter's own daily cap on free models. */
const WINDOW_MS = 10 * 60 * 1000, MAX_PER_WINDOW = 24;
const hits = new Map();
function allowed(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) { hits.set(ip, recent); return false; }
  recent.push(now); hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return true;
}

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const sorry = (message, status, extra) => json({ error: { message, friendly: true, ...extra } }, status);
const UNAVAILABLE = 'The free models are not available right now. Use the on-device model or add your own key.';

/* The rules live here once. worker.js (Cloudflare) and api/chat.js (Vercel) both call handle().
   The key is passed in by the host and is never stored in this repository. */
export async function handle(request, key) {
  {
    if (request.method === 'GET') return json({ enabled: Boolean(key) });
    if (request.method !== 'POST') return json({ error: { message: 'Method not allowed.' } }, 405);
    if (!key) return sorry(UNAVAILABLE, 503);

    // Only this site's own pages may use the pool.
    const origin = request.headers.get('origin');
    let host = request.headers.get('host');
    try { host = new URL(request.url).host || host; } catch {}
    try { if (!origin || new URL(origin).host !== host) return json({ error: { message: 'Forbidden.' } }, 403); }
    catch { return json({ error: { message: 'Forbidden.' } }, 403); }

    const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
    if (!allowed(ip)) return sorry('You are sending free questions very quickly. Wait a few minutes, or switch to the on-device model or your own key.', 429);

    let body;
    try { body = await request.json(); } catch { return json({ error: { message: 'Bad request.' } }, 400); }
    const model = String(body?.model || '');
    if (!FREE_MODEL.test(model) || NOT_SHAREABLE.test(model)) return json({ error: { message: 'Only free models can be used here.' } }, 400);
    if (!Array.isArray(body.messages) || !body.messages.length) return json({ error: { message: 'Bad request.' } }, 400);
    // Up to two stand-in models for when the chosen one is busy. Each must pass the same $0 check.
    const usable = id => typeof id === 'string' && id !== model && FREE_MODEL.test(id) && !NOT_SHAREABLE.test(id);
    const fallbacks = [...new Set(Array.isArray(body.fallbacks) ? body.fallbacks.filter(usable) : [])].slice(0, 2);
    const messages = body.messages.slice(-MAX_MESSAGES).map(m => ({
      role: m?.role === 'assistant' ? 'assistant' : 'user',
      content: String(m?.content ?? '').slice(0, MAX_CHARS_EACH),
    }));
    if (messages.reduce((n, m) => n + m.content.length, 0) > MAX_CHARS_TOTAL) {
      return sorry('That conversation is too long for the free models. Start a new chat, or use your own key.', 413);
    }

    let upstream;
    try {
      upstream = await fetch(UPSTREAM, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': `https://${host}`,
          'X-Title': 'Side by Side AI',
        },
        body: JSON.stringify({ model, messages, stream: true, max_tokens: MAX_OUTPUT_TOKENS, ...(fallbacks.length ? { models: fallbacks } : {}) }),
      });
    } catch { return sorry(UNAVAILABLE, 502); }

    if (!upstream.ok) {
      // Pass OpenRouter's own reason along for debugging (shown only in the browser console, never the key).
      let detail = '';
      try { const e = (await upstream.json())?.error; detail = String(e?.metadata?.raw || e?.message || ''); } catch {}
      const why = { upstream: upstream.status, detail: detail.replace(/sk-[\w-]{8,}/g, '[key]').slice(0, 240) };
      if (upstream.status === 429) {
        return /per-day|per day|daily/i.test(detail)
          ? sorry("Today's shared free answers are used up. Use the on-device model or your own key, or come back tomorrow.", 429, why)
          : sorry('The free models are busy right now. Try again in a minute, pick another one, or use the on-device model.', 429, { ...why, retry: true });
      }
      if (upstream.status === 404) return sorry("This free model isn't available right now. Pick another one.", 404, { ...why, retry: true });
      return sorry(UNAVAILABLE, 502, why);
    }
    return new Response(upstream.body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
    });
  }
}
