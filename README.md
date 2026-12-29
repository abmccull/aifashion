# StyleTryOn

StyleTryOn is a virtual try-on prototype. The mobile app captures a photo of a person and a clothing item. The API is meant to return an AI image of that outfit on the person, then save the look to a wardrobe.

This repository is a monorepo with two Node packages and a Supabase schema. There is no root `package.json`. Install and run `backend/` and `mobile/` separately.

The December 2026 health report is in [docs/AUDIT-2026-12.md](./docs/AUDIT-2026-12.md). Read that before treating any screen as production-ready. Several flows still stub network, payment, and render work.

## Repository layout

```
aifashion/
├── mobile/                 Expo / React Native app
│   ├── App.tsx             App entry
│   ├── app.config.js       Expo config (display name StyleTryOn)
│   └── src/
│       ├── navigation/     Root stack
│       ├── screens/        Shipping screens
│       ├── components/     Shared UI used by those screens
│       ├── services/       Supabase client and logging
│       └── config/         Environment loader
├── backend/                Express API
│   ├── index.js            Process entry
│   └── src/
│       ├── index.js        Default HTTP + Socket.IO server
│       ├── routes/         Route modules
│       ├── middleware/     Auth, validation, rate limits
│       └── tests/          Jest suites
├── supabase/migrations/    PostgreSQL schema and RLS
├── docs/                   Design notes and the December audit
└── .github/workflows/      CI and manual legacy workflows
```

`App.tsx` is the mobile graph that CI lints and typechecks. Other files under `mobile/src` are experimental or unused by the current navigator.

## Prerequisites

- Node.js 20.19.5 or newer (the backend sanitizer dependency requires this)
- npm 10
- A Supabase project if you want auth or data beyond local UI work
- Redis if you want queues and distributed rate limits
- Expo Go or a simulator for the mobile app

Copy example env files. Never commit real secrets.

## Backend

```bash
cd backend
cp .env.example .env
# Fill SUPABASE_*, JWT_SECRET, SESSION_SECRET, and Stripe placeholders.
# JWT_SECRET must satisfy the checks in src/config/environment.js.
npm ci
npm run dev
```

`npm ci` uses `backend/.npmrc` (`legacy-peer-deps=true`) because the current OpenTelemetry packages have a peer conflict.

Useful scripts:

| Script | Purpose |
| --- | --- |
| `npm start` | Run `index.js` |
| `npm run dev` | Run with nodemon |
| `npm run lint` | ESLint on `src/` |
| `npm run typecheck` | Syntax-check the JS entry files |
| `npm run test:ci` | Jest core suite |

Default local URL: `http://localhost:3000`  
Liveness: `GET /health` and `GET /health/live`

The default server mounts `/v1/looks`, `/v1/base-looks`, `/v1/try-on`, `/v1/wardrobe`, `/v1/renders`, and `/v1/receipt`. Auth and user route modules exist in `src/routes/` and are not mounted by this process.

Backend auth and health code currently query `public.users`. The migrations create `public.profiles`. Do not run production migrations from this README. Schema alignment is a reviewed follow-up.

## Mobile

```bash
cd mobile
cp .env.example .env.development
# Set SUPABASE_URL, SUPABASE_ANON_KEY, and API_BASE_URL.
npm ci
npm start
```

`app.config.js` loads `.env.development` (or `.env.$NODE_ENV`) and requires the Supabase URL and anon key.

Useful scripts:

| Script | Purpose |
| --- | --- |
| `npm start` | Expo dev server |
| `npm run ios` / `npm run android` | Open a simulator |
| `npm run lint` | ESLint on the shipping graph |
| `npm run type-check` | `tsc --noEmit` on the shipping graph |
| `npm test -- --watchAll=false --ci` | Jest core suite |

The paywall does not talk to the App Store or Play Billing yet. It simulates a subscription result. Plan cards do not hardcode store prices.

## Tests and CI

Pull requests and pushes to `main` run `.github/workflows/ci.yml`:

1. Backend: `npm ci`, lint, typecheck, `test:ci`
2. Mobile: `npm ci`, lint, typecheck, Jest

Legacy workflows for blue-green deploy, security scan, performance tests, and the old combined pipeline are manual (`workflow_dispatch`) only. They do not deploy or migrate on push.

Stale Jest files that no longer match current modules are ignored. The suites CI runs are listed in `backend/jest.config.js` and `mobile/jest.config.js`.

## Environment files

| File | Role |
| --- | --- |
| `backend/.env.example` | API secrets and service URLs |
| `mobile/.env.example` | Expo public config |

Required backend values include Supabase URL and keys, `JWT_SECRET`, `SESSION_SECRET`, and the Stripe variables enforced by env validation. Redis is optional for a basic local boot; rate limiting and queues need it.

## Known gaps

These are documented in the audit and are not hidden by the green CI checks:

- `users` vs `profiles` schema mismatch
- Auth routes not mounted on the default server
- Try-on, save, and purchase flows still simulated in the app
- Remaining npm advisories that need major upgrades
- Experimental mobile modules that still fail a full-tree typecheck

## Further reading

- [docs/AUDIT-2026-12.md](./docs/AUDIT-2026-12.md) — current health report
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — intended system shape
- [docs/API.md](./docs/API.md) — API notes
- [docs/DATABASE.md](./docs/DATABASE.md) — older schema notes; compare with `supabase/migrations/`
- [docs/TRY_ON_FLOW.md](./docs/TRY_ON_FLOW.md) — intended try-on flow

Older documents still use the Nano-Banana name and some banana-era wording. Prefer the migrations, `backend/src/index.js`, and `mobile/App.tsx` when those docs disagree with the code.
