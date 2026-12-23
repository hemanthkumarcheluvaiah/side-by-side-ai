# Side by Side AI

Ask one question and see two AI models answer side by side, then check each other's work.

**Try it live:** https://side-by-side-ai.parley-hemanth.workers.dev

Free for visitors, with no account, and free to run: a static site plus one small function, both
within Cloudflare's free plan. No ads and no payments.

## What it does

- **Free models**: open models answer with no key and no setup, through a small shared daily allowance.
  When a model is busy, a stand-in answers and the app says which one.
- **On this device**: runs a small model in the browser with WebLLM. No key, nothing leaves the device.
- **Your own key**: OpenRouter, OpenAI, Anthropic (Claude) or Google (Gemini). Keys stay in the
  browser's local storage and go only to the provider picked.
- **Compare**: one question, two models, answers next to each other (stacked on a phone).
- **Discuss**: each model reads the other's answer, says where it disagrees, and corrects itself. Up to 3 rounds.
- **Final answer**: one model merges both answers and the discussion into a single reply. You can rewrite it with the other model.
- **Saved chats**: a sidebar lists past chats (a slide-out drawer on phones). Stored only in the browser.
- Installable as a PWA, opens offline. On-device models also answer offline once downloaded.

## Files

The site's own files are in `public/`. Everything else is at the top level.

| File | Purpose |
| --- | --- |
| `index.html` | The whole app: markup, styles and script. No build step. |
| `sw.js` | Service worker. Caches only the app's own files. |
| `relay.js` | The optional free relay and all its rules. Off until `OPENROUTER_API_KEY` is set. |
| `worker.js`, `wrangler.jsonc` | Cloudflare entry and settings. |
| `api/chat.js` | Vercel entry. It only forwards to `relay.js`. |
| `package.json` | Marks the code as ES modules. No dependencies. |
| `manifest.webmanifest` | PWA name, colours, icons. |
| `icon-192.png`, `icon-512.png` | App icons. |
| `bricolage-grotesque.woff2` | Heading font, self-hosted. |
| `bricolage-grotesque-OFL.txt` | The font's license (SIL Open Font License 1.1). |

## Deploy on Cloudflare (free)

This runs as a Cloudflare Worker with static files. Cloudflare serves everything in `public/` for
free with no request or bandwidth pool, so this app cannot crowd out other sites on the same
account. Only the free relay counts against the free plan's 100,000 Worker requests a day.

1. In the Cloudflare dashboard: Workers & Pages, Create application, From Git repository, GitHub.
   Pick this repository. `wrangler.jsonc` tells Cloudflare everything else.
2. Deploy. The site gets a `workers.dev` address.
3. Optional free shared option: the Worker's Settings, Variables and Secrets, add a **Secret**
   named `OPENROUTER_API_KEY` (a Secret survives later deploys; a plain variable may not), then
   check that `GET /api/chat` returns `{"enabled":true}`.

Checked with Cloudflare's local runtime (`wrangler dev`) and on a live deploy: the page, font, service worker and
manifest are served, source files are not, and the relay routes, switches on with the secret, and
enforces its rules.

## Deploy on Vercel (alternative)

1. Fork or copy this repository.
2. In Vercel: Add New → Project → import the repo. Framework preset: **Other**. No build command, no output directory.
3. Deploy. The service worker only registers on `https`, so test the install prompt on the live URL.

To try it locally first: `python3 -m http.server 8000` inside `public/`, then open `http://localhost:8000`.
The free option needs the relay, so it stays hidden when run this way.

## Free shared option (optional, $0)

`relay.js` is a small relay that lets visitors try open models with no key.
It stays switched off, and the "Free" tab stays hidden, until the host has an
`OPENROUTER_API_KEY`.

Set it up:

1. Create a free account at openrouter.ai. Do not add a card and do not buy credits.
2. Create an API key there.
3. On Cloudflare: the Worker's Settings, **Runtime** variables and secrets, add a Secret named
   `OPENROUTER_API_KEY`. (Not the Builds section: build variables never reach the running app.)
   On Vercel: project Settings, Environment Variables, same name, then redeploy.
4. `GET /api/chat` should now return `{"enabled":true}`.

Rules the relay keeps:

- It only calls model IDs ending in `:free`, which cost $0, so it cannot spend money.
- It never uses OpenRouter's own `openrouter/...` listings. Those include unnamed test
  models whose terms do not allow passing access on to other people.
- It only answers requests that come from this site's own pages.
- Free models are often busy. Each free question names up to two stand-in free models, and
  OpenRouter moves to the next one by itself. The app shows which model actually answered.
- It caps question length and answer length, and slows down anyone sending many requests.
- Each browser gets `FREE_PER_DAY` answers a day (set in `index.html`).
- OpenRouter's daily cap on free models is the hard ceiling for the whole site.
  When it is used up, the app says so and points to the on-device model or the visitor's own key.

Never put the key in the code, in this repository, or in a chat. To switch the
free option off, delete the secret.

OpenRouter's terms (read 22 Dec 2026, last updated 31 Aug 2026) allow building the
service into your own product for your own visitors, make you responsible for how
they use it, and forbid reselling access. So this option must stay free, and the
picker links to OpenRouter's terms. Re-read the terms if this ever grows.

Privacy: unlike every other option, free shared questions pass through this
site's relay to OpenRouter, and the model's host may keep them. The app says so
in the picker and in Settings. The relay itself stores nothing.

## What was tested, and what was not

Tested in headless Chrome at phone (390 px) and desktop widths, light and dark, with the provider
APIs mocked: model picker and search, adding a key, streaming, answer formatting (headings, lists,
tables, code, links, HTML escaping), error cards and Try again, follow-up history per model,
discussion rounds, the final answer, saved chats, stand-in models, and chats surviving a reload.

Tested on the live site with real free models through the relay: answers, stand-ins when a model was
busy, one discussion round, and a retry after a model timed out.

**Not tested yet:**

- **Your own key** with OpenRouter, OpenAI, Anthropic and Gemini. If a provider rejects browser
  requests or changes its API, its card shows the error.
- **On-device models.** The test machine has no WebGPU. First load downloads 0.4–3.7 GB; expect the
  two larger ones to fail on most phones.
- **iPhone Safari and Samsung Internet**, including Add to Home Screen and the bottom sheets.

## Design

- Two functional colours only: cobalt marks model A, amber marks model B. Everything else is neutral.
- Body text uses the device's system font, so it reads as native on iPhone, Samsung and desktop.
  Headings use one self-hosted font, Bricolage Grotesque.
- True white in light mode, true black in dark mode. Follows the device setting.
- Model choice lives in chips above the message box; tapping one opens a sheet (bottom sheet on phones).
- Colour and type tokens are at the top of the `<style>` block in `index.html`.

## Changing things

- **Add or remove a provider**: edit the `PROVIDERS` object in `index.html`. Each entry is self-contained
  (`label`, `needsKey`, `listModels`, `chat`). Deleting an entry removes it everywhere.
- **On-device model list**: edit `LOCAL_MODELS`. IDs must exist in WebLLM's prebuilt list for the pinned version.
- **WebLLM version**: pinned in `WEBLLM_URL` (0.2.89). Bump it deliberately and re-test.
- **Rename the app**: title and brand in `public/index.html`, name in `public/manifest.webmanifest`.
- **After any change**: bump `CACHE` in `sw.js` (for example `sbs-v12` → `sbs-v13`) so installed copies update.

## Known limits (v1)

- Chats are kept only in the browser: up to 30 chats, last 40 questions each. They do not sync between devices.
- Text only: no images, files or voice.
- The free models share OpenRouter's small daily allowance for the whole site, answers can take from a
  couple of seconds to about 20, and the models on offer change as OpenRouter's free list changes.
- Discuss and Final answer send extra requests on the user's key (one per model per step). Small on-device models are weak at critique.
- The discussion prompts are in `discussPrompt` and `finalPrompt` in `index.html`; tune the wording there.
- Two on-device models in Compare run one after the other, reloading each time. It works but is slow.
- Some newer OpenAI models may not accept the chat-completions endpoint; they show an error card.
- API keys in local storage can be read by anything running on the same origin. Host this app on its
  own domain or subdomain, and don't add third-party scripts to it. The one outside script here is
  Cloudflare Web Analytics, from the same company that hosts the site; remove its tag at the end of
  `index.html` if you fork this, or swap in your own token.

## Credits and licenses

This project's own code is under the MIT License (see `LICENSE`). The font file keeps its own
license (`bricolage-grotesque-OFL.txt`).

- [WebLLM](https://github.com/mlc-ai/web-llm) by MLC — Apache-2.0. Loaded from jsDelivr only when an
  on-device model is used.
- Headings use Bricolage Grotesque (SIL Open Font License 1.1), self-hosted from the `@fontsource-variable/bricolage-grotesque` package. Body text uses the device's system font.
- No other libraries.
- **Model weights have their own licenses.** SmolLM2 and Qwen3 are believed to be Apache-2.0 and
  Phi-3.5 mini MIT; confirm each on its model card. Llama and Gemma were left out of the on-device
  list because their licenses are not MIT/Apache/BSD/ISC.
