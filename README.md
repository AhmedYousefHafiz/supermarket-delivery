# Supermarket Delivery Management System – Phase 2 (Database & Authentication)

Two independently runnable applications:

# Supermarket Delivery Management System

Order and delivery management for a supermarket, with a customer shop, employee dashboard, admin
back office and a WhatsApp ordering bot. Arabic/English with RTL support.

| App                           | Stack                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| [`backend/`](backend)         | Node.js, Express 5, TypeScript, Mongoose (MongoDB), Zod, JWT, Swagger UI, Vitest                       |
| [`frontend/`](frontend)       | React 19, Vite, TypeScript, Tailwind CSS 4, React Router, TanStack Query, Zustand, Axios, i18next, PWA |
| [`whatsapp-bot/`](whatsapp-bot) | Node.js service that takes orders over WhatsApp and creates them through the backend                 |

## Features

- Staff login (admin, manager, sales, delivery) and customer login (SMS OTP, or mobile-only for demos).
- Customer shop: categories, products with images, basket and checkout with stock reservation.
- Admin: customers (with Google Map address picker), categories and products CRUD, product image upload.
- Employee dashboard with live orders; orders from the app and from WhatsApp.

## Prerequisites

- Node.js 20+ and npm
- Docker (optional, for MongoDB / the full stack)
- A MongoDB instance: the bundled Docker container **or** a MongoDB Atlas cluster

## Quick start (Docker, everything)

```bash
cp .env.example .env          # then set JWT_SECRET (see the file for how to generate one)
docker compose up --build
```

- Web app: http://localhost:8080
- API: http://localhost:4000/api/v1/health
- Swagger UI: http://localhost:4000/api/docs

If port 27017 is busy, set `MONGO_HOST_PORT` in `.env`. To use Atlas, set `MONGODB_URI` in `.env`.
The Docker frontend is built with `VITE_USE_MOCKS=false`, so login goes to the real API. Create the first admin
(see "Seeding an admin" below) before logging in.

## Local development (without Docker for the apps)

### 1. Database

```bash
docker compose up -d mongo     # local MongoDB on localhost:27017
```

For Atlas, create a cluster, add a database user, allow your IP, and use the `mongodb+srv://…` string.

### 2. Backend (http://localhost:4000)

```bash
cd backend
cp .env.example .env           # set JWT_SECRET (>= 32 chars) and MONGODB_URI
npm install
npm run dev
```

Scripts: `dev`, `build`, `start`, `test`, `typecheck`, `lint`, `format`, `seed`, `seed:admin`.

Endpoints (prefix `/api/v1`): `GET /health`, `POST /auth/login`, `GET /auth/me`. Docs: `/api/docs`
(JSON: `/api/docs.json`).

### 3. Frontend (http://localhost:5173)

```bash
cd frontend
cp .env.example .env.local     # optional
npm install
npm run dev
```

- `VITE_USE_MOCKS=true`: login and dashboards use sample data; no backend required. Log in with
  `customer@demo.com`, `employee@demo.com` or `admin@demo.com` and any password of 8+ characters.
- `VITE_USE_MOCKS=false` (default): login calls the real backend (via the Vite proxy to `localhost:4000`).
  Dashboards still show sample data until their APIs exist.

Scripts: `dev`, `build`, `preview`, `test`, `typecheck`, `lint`, `format`.

### Seeding

```bash
cd backend
SEED_ADMIN_EMAIL=admin@example.com SEED_ADMIN_PASSWORD='choose-a-strong-one' \
SEED_STAFF_PASSWORD='another-strong-one' npm run seed        # branch MAIN, admin, manager, sales, delivery, 3 customers
SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... npm run seed:admin   # branch + admin only (always used in production)
```

Idempotent. Without `SEED_STAFF_PASSWORD` a random password is generated and printed once.
With Docker: `docker compose exec -e SEED_ADMIN_EMAIL=... -e SEED_ADMIN_PASSWORD=... backend node dist/scripts/seed.js --admin-only`.

## Phase 2 – authentication & data model

- Employees (`admin|manager|sales|delivery`) log in with email **or** Egyptian mobile + password
  (`POST /auth/employee/login`); bcrypt hashing, lockout after repeated failures, short-lived access JWT,
  opaque refresh tokens with rotation and reuse detection, logout, activation/deactivation.
- Customers log in with an SMS OTP (`send-otp` / `verify-otp`); first successful verification registers them.
  OTPs are HMAC-hashed, expire, are attempt-limited and resend-throttled. `SMS_PROVIDER=mock` is for development
  only (OTP is logged, never in production; production startup rejects it unless `ALLOW_MOCK_SMS_IN_PRODUCTION=true`).
- Middleware: `authenticate`, `authorize(...roles)`, `validate`, `branchAccess`.
- Endpoints: `/auth/*`, `/users`, `/customers` (+ `/search`, `/:id/addresses`), `/addresses/:addressId`, `/branches`.
  Full reference in Swagger at http://localhost:4000/api/docs. Schema: [docs/DATABASE.md](docs/DATABASE.md).
- Customer locations: in Admin → Customers → Edit, addresses can be set by clicking/dragging a pin on a Google Map.
  Set `VITE_GOOGLE_MAPS_API_KEY` (Maps JavaScript API key, restricted by HTTP referrer; build-time for Docker).
  Without a key the latitude/longitude fields still work.
- Phase 1 `POST /auth/login` is kept (deprecated) so the existing frontend keeps working.
- Known limits: access tokens stay valid until they expire (15m) after logout/deactivation; no IP rate limiting yet.

## WhatsApp ordering bot

`whatsapp-bot/` is a separate service that takes orders over WhatsApp (Meta Cloud API) and creates them
through the backend's key-protected `/api/v1/bot/*` endpoints (`BOT_API_KEY`). Orders show up on the
employee dashboard (`/employee`) and via `GET /api/v1/orders`. See [whatsapp-bot/README.md](whatsapp-bot/README.md).

## Tests

```bash
cd backend && npm test      # 93 tests: phone, database, env, employee/customer auth, authorization, customers, addresses
cd frontend && npm test     # routing/guards, login validation & flow, RTL switch, mock auth
```

Backend tests use Vitest + Supertest against a dedicated in-memory MongoDB (`mongodb-memory-server`, binary
downloaded on first run); each test file gets its own database. Set `TEST_MONGODB_URI` to use a real server.

## Architectural decisions

1. **Modular monolith, layered per module** – `modules/<name>/{routes,controller,service,repository,schema,model}`.
   Routes only declare wiring + validation; controllers translate HTTP; services hold business logic and depend on
   a repository _interface_ (dependency inversion), so logic is unit-testable without MongoDB. New business
   modules are added by creating a folder and mounting its router in `app.ts` (the composition root).
2. **`createApp(deps)` separate from `server.ts`** – the app is built without listening or connecting to the DB,
   which makes HTTP tests fast (Supertest) and dependencies injectable.
3. **Fail-fast env validation (Zod)** – the process refuses to start with a missing/weak `JWT_SECRET` or bad
   Mongo URI. No credentials are in code; only `.env.example` files are committed.
4. **One API contract** – success: `{ success: true, data, meta? }`; failure:
   `{ success: false, error: { code, message, details? } }`. `AppError` subclasses plus a single error handler map
   domain errors, Zod errors (422) and malformed JSON (400); unknown errors become a generic 500 (no leak in production).
5. **JWT foundation** – `authenticate` + `authorize(...roles)` middleware, roles `customer | employee | admin`.
   Login responses are identical for unknown email / wrong password / inactive user, with a dummy hash compare to
   limit user enumeration. Passwords use bcrypt (cost 12).
6. **Health endpoint reports DB state** – 200 `ok`, 503 `degraded`; used by the Docker `HEALTHCHECK`.
7. **Swagger via a hand-maintained OpenAPI document** – no annotations scattered in code and no extra runtime
   dependencies; each module adds its paths to `docs/openapi.ts`.
8. **Frontend feature modules** – `modules/<feature>/{pages,api,mock}`. Pages call only `api/*`. Sample data
   lives in `mock/` and is the only thing to replace when a real endpoint lands, keeping mock and production
   integration clearly separated. `core/` holds cross-cutting infra (Axios client, stores, i18n), `shared/` reusable UI.
9. **State split** – server state in TanStack Query, client state (auth session, language) in small Zustand stores.
10. **RTL via logical properties** – Tailwind `ms-/me-/start-/end-/text-start` utilities plus `<html dir>` set from
    the language store, so layouts flip automatically with no separate RTL stylesheet. Numbers and currency use
    `Intl` with `ar-EG`.
11. **PWA via `vite-plugin-pwa`** – generated manifest and Workbox service worker (autoUpdate), SPA navigation
    fallback that never captures `/api/*`; nginx serves the SW/manifest with `no-cache`.
12. **Docker** – multi-stage images, non-root backend, nginx serving the SPA and proxying `/api` to the backend
    (same origin, no CORS needed in production), Mongo with a health-gated startup.

## Project structure

```
supermarket-delivery/
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── src/
│   │   ├── app.ts, server.ts
│   │   ├── config/        env.ts, database.ts
│   │   ├── core/          errors, http (response helpers), middleware, auth (jwt), logger
│   │   ├── docs/          openapi.ts
│   │   ├── modules/       health/, auth/
│   │   └── scripts/       seed.ts
│   └── tests/
└── frontend/
    ├── public/            icons
    └── src/
        ├── app/           router, providers
        ├── core/          api, config, i18n (en/ar), stores
        ├── shared/        layouts, components, formatting
        └── modules/       auth/, customer/, employee/, admin/
```

## Next steps (later phases)

See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) for status, known gaps, gotchas and the roadmap, and
[AGENTS.md](AGENTS.md) for coding conventions.

### Customer sign-in without an SMS code

Set `CUSTOMER_OTP_REQUIRED=false` (backend) to let customers sign in with their mobile number only
(`POST /api/v1/auth/customer/login`; the login page adapts via `GET /api/v1/auth/config`).
This is convenient for demos but **insecure**: anyone who knows a customer's number can sign in as them.

### Product images

Admins upload product images (PNG, JPEG or WebP, up to 2 MB) from Admin → Products. Files are stored in
`UPLOADS_DIR` (the `uploads-data` Docker volume) and served publicly at `/api/v1/catalog/images/:file`.

## Default accounts

None are committed. Create the first admin with the seed command above and change passwords before any real use.
