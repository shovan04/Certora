# AGENTS.md

Instructions for AI coding agents working on the Bulk Certificate Generator.

## Read first
1. `PRD.md`: what to build and why
2. `TRD.md`: how to build it

If code and these files disagree, stop and ask.

## Project
Users upload a PDF template and Excel or CSV data, place fields on a canvas, generate certificates through a Redis queue and download a ZIP.

**Current scope (v1):**
- Anonymous access with cookie-based visitor identity (`__Host-visitor`): no passwords or accounts.
  Every template/asset/job query is scoped to the visitor; recovery links can restore a visitor on
  another browser. Never accept a user id from a URL, body, or header.
- Elements: text, certificate ID, QR code, and uploaded PNG/JPEG images (max 2 MB, real decode
  before storage). Image assets are owner-scoped when rendered.
- Redis queue (Upstash) renders batches in 25-row chunks with an inline fallback; results download
  as a ZIP with `manifest.csv`.
- Frontend-first approach: build a clean, minimal UI before backend integration

## Stack
Astro (static) with React islands, Tailwind CSS, Hono on Cloudflare Workers, D1 with Prisma, R2, Upstash Redis, pdf-lib.

## Commands
Create these scripts in `package.json` during setup.

| Command | Does |
| --- | --- |
| `pnpm install` | Install dependencies |
| `pnpm dev` | Astro dev server and `wrangler dev`, with `/api` proxied |
| `pnpm typecheck` | Check types |
| `pnpm test` | Run Vitest |
| `pnpm build` | Build Astro into `dist/` |
| `pnpm db:migrate` | Apply D1 migrations locally |
| `pnpm db:generate` | Regenerate the Prisma client (also runs on backend install) |
| `pnpm run deploy` | Build and `wrangler deploy` |

## Layout
- `frontend/`: Astro pages and React components
- `backend/`: Hono Worker (`server.ts` entry; `src/` layered routes → controllers → services → repositories)
- `shared/`: types, schemas, patterns, coordinates, renderer
- `prisma/`, `migrations/`: database

## Conventions
- TypeScript strict mode. No `any` without a comment explaining it.
- Validate all external input with Zod schemas from `shared/`.
- Element positions are PDF points with a top-left origin. Convert only in the renderer.
- Preview and generation use the same renderer.
- Every queue handler must be safe to run twice.
- Every query for user data filters by `userId`.

## Do not
- Use npm or yarn. Use pnpm.
- Add ShadCN.
- Use Node-only APIs or native modules in `backend/` or `shared/`.
- Use BullMQ or TCP Redis clients. Use `@upstash/redis`.
- Rely on Prisma transactions (D1 does not support them through Prisma).
- Load a whole batch of PDFs into memory.
- Commit secrets. Local values go in `.dev.vars`.

## Ask before
- Adding a dependency
- Changing the database schema or element schema
- Running remote migrations or deploying

## Definition of done
- `pnpm typecheck` and `pnpm test` pass
- New logic has tests
- Rendering changes are checked with Bengali text and a rotated page
- TRD.md is updated if the design changed