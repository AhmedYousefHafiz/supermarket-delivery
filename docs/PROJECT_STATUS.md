# Project status and knowledge base

Last updated: 2026-12-28 (end of Phase 1).

## Requirements (original brief)

Production-ready Supermarket Delivery Management System.

- **Backend:** Node.js, Express, TypeScript, MongoDB Atlas, Mongoose, Zod, JWT auth foundation,
  centralized error handling, env config, Swagger, health check.
- **Frontend:** React, Vite, TypeScript, Tailwind, React Router, TanStack Query, Zustand, Axios, PWA,
  Arabic + English, RTL.
- Two apps (`frontend`, `backend`), modular structure with independent business modules.
- Rules: don't implement all business modules yet; no business logic in route handlers; clean code/SOLID;
  independently runnable apps; meaningful tests; no hardcoded credentials; explain architectural decisions.
- Initial screens: Login, Customer home, Employee dashboard, Admin dashboard, responsive navigation, with
  realistic sample data kept separate from production API integration.

## Phase 2 – done (database & authentication)

- 7 collections (users, customers, addresses, branches, refreshtokens, otpchallenges, auditlogs); see
  [DATABASE.md](DATABASE.md). Employee + customer OTP auth, RBAC and branch scoping, audit logging, seed script,
  OpenAPI for all endpoints, 93 backend tests (Vitest + mongodb-memory-server).
- Decisions: Vitest kept instead of Jest; bcrypt instead of Argon2id; extra `otpchallenges` collection for OTP
  state; legacy `POST /auth/login` retained for the Phase 1 frontend (frontend not yet migrated to the new endpoints).
- Gaps: access tokens remain valid until expiry after logout/deactivation; no IP rate limiting; no real SMS provider.
- Gotcha: `docker-compose` passes `NODE_ENV` (default production) and rejects the mock SMS provider in production.

## WhatsApp bot – done (minimal)

`whatsapp-bot/` service + backend `orders` module and `/bot/*` endpoints (x-bot-key). Free-text orders only;
no catalogue/pricing, no branch scoping on orders, in-memory sessions. Env: `BOT_API_KEY`, `WHATSAPP_*`.

## Phase 1 – done

- Backend: Express 5 app (`createApp` composition root), env validation, Mongo connection, response and error
  contract, JWT `authenticate`/`authorize`, `health` module (200/503 by DB state), `auth` module
  (`POST /auth/login`, `GET /auth/me`), Swagger UI (`/api/docs`, JSON at `/api/docs.json`),
  `seed:admin` script, 14 tests.
- Frontend: routing with role guards, auth/customer/employee/admin modules with mock data, shared layouts and
  responsive nav (top bar on desktop, bottom tabs on mobile), EN/AR with RTL, PWA (manifest + Workbox service
  worker, generated icons in `public/`), 8 tests.
- Infra: Dockerfiles (multi-stage, non-root backend, nginx for SPA + `/api` proxy), `docker-compose.yml`
  (mongo + backend + frontend), `.env.example` files, ESLint + Prettier in both apps, README.
- Verified: typecheck, lint, tests, builds; full Docker stack healthy; real login against MongoDB through nginx.

## Not done / known gaps

- No MongoDB Atlas connection was tested (no credentials); the code only needs `MONGODB_URI`.
- No registration endpoint, refresh tokens, password reset, rate limiting, request IDs, or CI pipeline.
- Dashboards, customer home and the employee queue use sample data only (see each module's `mock/` and `api/`).
- No logout endpoint (client just clears its session).
- No code splitting (one ~490 kB JS bundle); no frontend E2E tests; no backend integration tests against a real Mongo.
- Browser/visual QA (including RTL appearance) has not been done manually, only via automated tests.
- `README.md` and `docker-compose.yml` were not run through Prettier.
- Roles `customer|employee|admin` and order statuses `pending|preparing|out_for_delivery|delivered|cancelled`
  are hardcoded lists (statuses exist in frontend sample data only so far).
- Currency is assumed to be EGP and sample data is Egyptian (Cairo areas); confirm with the business.

## Roadmap (suggested order)

1. Users & registration (customer sign-up, admin creates employees), refresh tokens, rate limiting on `/auth/login`.
2. Catalog: categories, products, inventory/stock (replace customer home mocks first).
3. Cart & checkout, addresses and delivery areas/slots.
4. Orders and status workflow (pending → preparing → out_for_delivery → delivered/cancelled), employee queue API.
5. Delivery assignment (drivers) and tracking.
6. Admin reporting (replace admin mocks), notifications.
7. CI pipeline, integration tests with a real/in-memory Mongo, request logging with IDs, code splitting.

For each new module: backend folder + router mounted in `app.ts` + OpenAPI paths + tests; frontend module with
`api/` (real) and, only if needed meanwhile, `mock/`; add EN + AR strings.

## Architectural decisions (why)

1. **Modular monolith, layered modules** – small to operate, clear boundaries; services depend on repository
   interfaces so logic is testable without a database.
2. **`createApp(deps)` separate from `server.ts`** – tests need an app without listening or DB connection.
3. **Zod env validation, fail fast** – refuse to boot with weak/missing secrets; credentials only via env.
4. **Single API contract and error handler** – `{success,data,meta?}` / `{success:false,error:{code,message,details?}}`;
   Zod errors map to 422, malformed JSON to 400, unknown errors to generic 500 (no leaks in production).
5. **JWT foundation** – bearer tokens, role middleware; identical 401 for unknown email, wrong password and
   inactive user, with a dummy bcrypt compare to reduce user-enumeration timing differences.
6. **Health reports DB state** – used by Docker `HEALTHCHECK`.
7. **Hand-maintained OpenAPI document** – no annotation clutter, no extra runtime deps.
8. **Frontend feature modules with `api/` vs `mock/` separation** – mocks are trivial to replace and obvious to find.
9. **Zustand for client state, TanStack Query for server state.**
10. **RTL through logical properties + `<html dir>`** – no separate RTL stylesheet.
11. **PWA with `vite-plugin-pwa`** – SPA fallback excludes `/api/*`; nginx serves `sw.js` and the manifest with `no-cache`.
12. **Mock mode is a frontend env flag** (`VITE_USE_MOCKS`); mock login derives the role from the email prefix and
    stores no passwords. Docker builds the frontend with mocks off.

## Gotchas learned (versions: Node 26, TypeScript 6, Express 5, Zod 4, Vite 8, Vitest 5, Tailwind 4)

- **Express 5:** `req.query` is a read-only getter, so validated output goes to `res.locals.validated`.
  Async handler errors propagate automatically (no `asyncHandler` wrapper needed).
- **TypeScript 6:** `baseUrl` is deprecated (error TS5101). No path alias is configured; use relative imports.
- **Zod 4:** use `z.email()`; error details come from `error.issues`.
- **bcryptjs 3** ships its own types; do not install `@types/bcryptjs`.
- **Vitest:** frontend config lives in `vite.config.ts` (imported from `vitest/config`); the backend has its own
  `vitest.config.ts`, and its tests set env vars in `tests/setupEnv.ts`.
- **ESM backend:** keep `.js` extensions on relative imports even though the sources are `.ts`.
- **Docker:** host port 27017 may be taken by another Mongo; set `MONGO_HOST_PORT` in `.env`. The compose file
  requires `JWT_SECRET` (even `docker compose down` complains without it; pass any value).
  A first `docker compose up --build` can fail once with a transient `npm ci` network error; retrying works.
- **Seeding against Docker Mongo:** run `npm run seed:admin` with `MONGODB_URI` pointing at the published host port.
- **PWA icons** are solid green PNGs with a white disc generated by a one-off script (not kept). Replace them with
  real brand artwork (`public/pwa-*.png`, `apple-touch-icon.png`, `favicon.svg`).
- Run `npm run format` in each app before committing.

## Environment variables

Backend (`backend/.env`): `NODE_ENV`, `PORT` (4000), `MONGODB_URI`, `JWT_SECRET` (>= 32 chars), `JWT_EXPIRES_IN` (1d),
`CORS_ORIGINS` (comma list), and for seeding `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
Frontend (`frontend/.env.local`): `VITE_API_BASE_URL` (/api/v1), `VITE_USE_MOCKS` (false), `VITE_PROXY_TARGET`.
Compose (`.env`): `JWT_SECRET`, `MONGODB_URI` (optional, for Atlas), `MONGO_HOST_PORT`, `JWT_EXPIRES_IN`, `CORS_ORIGINS`.
