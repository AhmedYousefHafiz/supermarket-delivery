# Project guide for contributors and AI assistants

Supermarket Delivery Management System. Monorepo-style layout with two independent apps:
`backend/` (Express 5 + TypeScript + Mongoose) and `frontend/` (React 19 + Vite + Tailwind 4).
Read [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) first for status, decisions, gotchas and the roadmap.

## Commands

| Task                | Backend (`cd backend`)  | Frontend (`cd frontend`) |
| ------------------- | ----------------------- | ------------------------ |
| Dev server          | `npm run dev` (:4000)   | `npm run dev` (:5173)    |
| Tests               | `npm test`              | `npm test`               |
| Type check          | `npm run typecheck`     | `npm run typecheck`      |
| Lint / format check | `npm run lint` / `npm run format:check` | same           |
| Build               | `npm run build`         | `npm run build`          |

Full stack: `cp .env.example .env` (set `JWT_SECRET`), then `docker compose up --build`.
Always run typecheck, lint and tests for the app you changed before finishing.

## Backend conventions

- Module layout: `src/modules/<name>/{<name>.routes,controller,service,schema,model,repository}.ts`.
- Route handlers contain **no business logic**: routes wire middleware, controllers translate HTTP,
  services hold logic and depend on a repository **interface** (injectable, so tests use in-memory fakes).
- Mount new routers in `src/app.ts` (composition root) and add their paths to `src/docs/openapi.ts`.
- Validate input with Zod through `validate({ body, query, params })`; read results from
  `res.locals.validated` (Express 5 makes `req.query` read-only, so do not assign to it).
- Respond with `sendSuccess(res, data, { status, meta })`; throw `AppError` subclasses
  (`core/errors/AppError.ts`). Never format errors in handlers; `errorHandler` owns the error contract:
  `{ success: false, error: { code, message, details? } }`.
- Protect routes with `authenticate` and `authorize(...roles)`. Roles: `customer | employee | admin`.
- Read configuration only from `config/env.ts` (Zod-validated). Never hardcode credentials or read `process.env` elsewhere.
- ESM project: relative imports need the `.js` extension.
- Tests live in `backend/tests/` (Vitest + Supertest). `tests/setupEnv.ts` provides test env vars.
  Build the app with `createApp({ userRepository: fake, isDatabaseUp: () => true })`.

## Frontend conventions

- Feature modules: `src/modules/<feature>/{pages,api,mock}`. Pages call only `api/*`; sample data lives only in `mock/`.
  Switching a screen to a real endpoint means editing that module's `api/*.ts` file only.
- `core/` = cross-cutting (Axios client, Zustand stores, i18n, env). `shared/` = reusable UI, layouts, formatters.
- Server state: TanStack Query. Client state: Zustand (`authStore`, `uiStore`, both persisted).
- Every user-facing string lives in its owner's `translations.json` (`modules/<feature>/i18n/`, `shared/i18n/`,
  or `core/i18n/locales/` for app-wide keys) as `"key": { "en": "...", "ar": "..." }`. Files are auto-merged;
  top-level keys must be unique.
- RTL: use Tailwind logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`); never `ml-`/`mr-`/`left-`/`right-`.
  Direction is set on `<html>` by the i18n module. Format money/numbers with `shared/format.ts` (EGP, `ar-EG`).
- `VITE_USE_MOCKS=false` (default) = real backend; `true` = mock login + sample data.
- Route guards in `ProtectedRoute` are UX only; the backend is the authority on authorization.
- Relative imports (no path alias is configured).

## Rules of engagement

- Do not put secrets in code or commit `.env` files; only `.env.example` files are committed.
- Keep the apps independently runnable. Keep changes small, and update docs/OpenAPI/locales with the code.
- Prefer adding focused tests for new behavior (auth, validation, guards, error contract).
