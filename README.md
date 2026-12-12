# Certora — Bulk Certificate Generator

Turn one PDF template and one Excel/CSV file into many personalised certificates, generated in the background and downloaded as a single ZIP.

> Product and technical sources of truth: [PRD.md](PRD.md) and [TRD.md](TRD.md). Current build state: [MEMORY.md](MEMORY.md).

## Workspace layout

```
certora/
├── frontend/     Astro (static) + React islands + Tailwind v4
├── backend/      Hono on Cloudflare Workers (layered architecture)
├── shared/       Types, Zod schemas, patterns, coordinates, PDF renderer
├── prisma/       Prisma schema (D1)
├── migrations/   D1 SQL migrations
└── wrangler.jsonc lives in backend/
```

## Backend architecture

```
backend/
├── server.ts              Worker entry: exports fetch + scheduled (binds Hono)
└── src/
    ├── index.ts           Hono app: middleware + routes
    ├── bin/               Operator scripts (not bundled)
    ├── configs/           Env parsing / app configuration
    ├── constants/         Queue keys, limits, static values
    ├── controllers/       HTTP layer (thin)
    ├── services/          Business logic
    ├── repositories/      D1 persistence
    ├── DTOClasses/        Request/response shapes + Zod validation
    ├── exceptions/        Typed HTTP errors
    ├── middlewares/       Env, auth, error handling
    ├── routes/            Hono route registration
    ├── utilities/         Response envelopes, helpers
    ├── interfaces/        Bindings, ports
    └── mappers/           Row/DTO ↔ domain mapping
```

Requests flow **route → controller → service → repository**; mappers keep D1 rows out of the HTTP layer.

## Prerequisites

- Node.js >= 24, pnpm 12+
- Cloudflare account with Workers Paid (PDF CPU needs it)
- `pnpm dlx wrangler login`

## Setup

```bash
pnpm install
cp backend/.dev.vars.example backend/.dev.vars   # fill in secrets

# one-time Cloudflare resources
pnpm dlx wrangler d1 create certora-db          # paste the id into backend/wrangler.jsonc
pnpm dlx wrangler r2 bucket create certora-files

# local database
pnpm db:migrate
pnpm dev
```

- Frontend: http://localhost:4321
- API: http://localhost:8787 (Astro proxies `/api` to it)

## Scripts

| Command | Does |
| --- | --- |
| `pnpm dev` | Astro dev server + `wrangler dev` together |
| `pnpm build` | Build the frontend into `frontend/dist` |
| `pnpm typecheck` | Typecheck every package |
| `pnpm test` | Vitest across packages |
| `pnpm db:migrate` | Apply D1 migrations locally |
| `pnpm db:generate` | Regenerate the Prisma client (runs on install too) |
| `pnpm db:generate` | Regenerate the Prisma client |
| `pnpm deploy` | Build frontend, then deploy the Worker |

## Notes for v1

- Generation uses a pull queue on Upstash Redis driven by a 1-minute cron (see TRD §7).
- Preview and generation share `shared/renderer`; positions are PDF points with a top-left origin.
- No Node-only APIs in `backend/` or `shared/`.
- Deployment topology is still open: the Worker currently serves only the API, while the Astro build is static. See MEMORY.md §6.
