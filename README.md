# FinMate — AI personal finance advisor

[![CI](https://github.com/PhatTanNg/finmate/actions/workflows/ci.yml/badge.svg)](https://github.com/PhatTanNg/finmate/actions/workflows/ci.yml)
**[Live demo → phattanng.github.io/finmate](https://phattanng.github.io/finmate/)** · [Tiếng Việt](README.vi.md)

A mobile-first personal finance app for Vietnamese people, including those living abroad. You talk to an AI advisor in Vietnamese, and it does the bookkeeping for you: it logs expenses, updates balances, sets goals and rebalances your funds. It handles 10 currencies, and it can also run entirely in your browser with no server at all.

> "trưa nay ăn 60k" · "AIB còn 5000 euro" · "gửi 800 euro về Việt Nam" · "bao giờ mình tự do tài chính?"

## Why it is interesting (for engineers)

| Area | What I built |
|---|---|
| **AI agent with tools** | The advisor drives the app through **74 tools** (read, write, clean up, merge, undo). Every write tool validates its input (negative amounts, absurd dates, impossible interest rates), so a model mistake cannot corrupt the ledger. |
| **Auditable AI** | Every AI change is recorded by **SQLite triggers** (about 6 ms even with 6,000 transactions), shown in an "AI activity" log with the reason, and can be **undone**, including the balance changes. |
| **Autopilot** | Hourly, the advisor reviews the data and proposes concrete actions with ready parameters (set a budget, add a recurring bill, extend a goal's deadline). Three modes: off, propose and wait for approval, or auto-apply safe actions. |
| **Works without AI** | A Vietnamese rule engine (about 30 intents, parses `60k`, `1tr5`, `1,2 tỷ`) answers when there is no key, no network, or the model fails. The UI says which engine answered. A circuit breaker avoids slow retries when offline. |
| **Runs with no server** | The same codebase builds a PWA where **SQLite compiles to WebAssembly**, persists to IndexedDB, and the Express routes are called **in-process** through a thin shim. Installable, works offline. Capacitor config included for iOS/Android. |
| **Multi-user and family** | Per-user SQLite files, shared family ledgers, guardian/child accounts with allowances, offline sync. |
| **Streaming UX** | Server-sent events show each tool step live ("Logging transaction…"), with a fallback to plain requests. Receipt photos are read by a vision model and are resized on the device, never stored. |

## Tech stack

Node.js 22 (`node:sqlite`) · Express · React + Vite · SQLite (WASM in the browser) · Service Worker/PWA · Capacitor · Anthropic API (optional) · Docker · Fly.io config · GitHub Actions · GitHub Pages

## Quality

- **60 unit tests**, **20 smoke suites**, 4 long-run simulations (12 simulated lifetimes, 58 checks), 72 checks for the in-browser build, and browser end-to-end journeys in CI.
- Everything runs without API keys: tests use a mock LLM and offline FX rates.

## Run it

```bash
npm install
npm run seed        # 6 months of sample data (Nam, 28, Ho Chi Minh City, VND)
npm run seed:ie     # or: Phat, 30, Dublin, EUR income + remittances to Vietnam
npm run dev         # API :4000 + web :5173
```

Requires Node.js ≥ 22.5. The AI advisor is optional: set `FINMATE_LLM_KEY` (see `.env.example`). Without it, the rule engine answers.

Serverless build (the one deployed on GitHub Pages):

```bash
npm run build:app && npm run preview:app   # http://localhost:5174
```

## Project layout

```
server/   Express API, SQLite schema, 74 AI tools, rule engine, autopilot, tests
web/      React UI, in-browser runtime (web/src/native), PWA, Capacitor config
```

Full feature documentation (in Vietnamese): [README.vi.md](README.vi.md).
