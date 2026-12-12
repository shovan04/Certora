# TRD: Bulk Certificate Generator

Status: Draft v1 · Date: 12 December 2026 · Companion to PRD.md

## 1. Architecture

```mermaid
flowchart LR
  B[Browser: Astro + React island] -->|/api| W[Worker: Hono]
  W --> D1[(D1)]
  W --> R2[(R2)]
  W --> Q[(Upstash Redis)]
  C[Cron, every minute] --> W
```

One Worker serves the static Astro build, the API, the verification page and the queue consumer. It runs on Workers Paid.

## 2. Stack
| Area | Package |
| --- | --- |
| Frontend | `astro`, `@astrojs/react`, `react`, `react-dom` |
| Styling | `tailwindcss`, `@tailwindcss/vite` (no ShadCN) |
| Editor | `konva`, `react-konva`, `zustand` |
| PDF preview | `pdfjs-dist` |
| Parsing | `xlsx` (SheetJS), `papaparse` |
| API | `hono`, `zod`, `@hono/zod-validator` |
| Queue | `@upstash/redis` |
| Database | `prisma`, `@prisma/client`, `@prisma/adapter-d1` |
| PDF output | `pdf-lib`, `@pdf-lib/fontkit` |
| QR | `qrcode-generator` |
| ZIP | `client-zip` |
| IDs | `nanoid` |
| Testing | `vitest`, `@cloudflare/vitest-plugin` |
| Tooling | `pnpm`, `wrangler`, TypeScript |

Notes:
- Use the current stable Astro (7.x) with static output. No Cloudflare adapter is needed.
- Install SheetJS from its official CDN tarball. The npm registry copy is outdated.
- `@cloudflare/vitest-pool-workers` is deprecated and renamed to `@cloudflare/vitest-plugin`; tests use its `cloudflareTest()` Vite plugin.
- Prisma 7 keeps the connection URL out of `schema.prisma` (driver adapter instead). The client is generated into `backend/src/generated/prisma` by `backend`'s `postinstall` and is gitignored.

## 3. Repository layout
```
frontend/       Astro pages + React islands (editor uses client:only="react")
backend/
  server.ts     Worker entry: fetch and scheduled handlers
  src/
    index.ts    Hono app: middleware + route registration
    routes/     Hono routers (thin)
    controllers/ services/ repositories/ DTOClasses/ mappers/
    middlewares/ exceptions/ configs/ constants/ utilities/ interfaces/ bin/
shared/         types, zod schemas, patterns, coordinates, renderer
prisma/         schema.prisma
migrations/     D1 SQL
```
Backend requests flow route → controller → service → repository. Static pages take IDs as query strings, for example `/editor?design=abc`.

## 4. Data model
| Model | Fields |
| --- | --- |
| User | id, email, name, createdAt |
| Template | id, userId, r2Key, page, width, height, rotation |
| Asset | id, userId, kind (image, font), name, r2Key |
| Design | id, userId, templateId, elements (JSON), updatedAt |
| Job | id, userId, designSnapshot (JSON), status, total, createdAt, expiresAt |
| Certificate | id, jobId, certId (unique), seq, rowData (JSON), status, attempts, r2Key, error, revokedAt |

Job progress is counted from Certificate statuses. Prisma transactions are not supported on D1, so every write must be safe to repeat.

## 5. Element schema
```ts
type Element = {
  id: string;
  type: "text" | "image" | "certId" | "qr";
  x: number; y: number; width: number; height: number; // PDF points, top-left origin
  source:
    | { kind: "column"; column: string }
    | { kind: "static"; value: string }
    | { kind: "pattern"; pattern: string }
    | { kind: "verifyLink" }
    | { kind: "random"; length: number };
  style?: { fontId: string; size: number; color: string;
            align: "left" | "center" | "right"; autoShrink: boolean };
};
```
Only the renderer converts to PDF's bottom-left origin, accounting for rotation and crop box. Random and sequence values are resolved once, at job creation.

## 6. API
| Method and route | Body → result |
| --- | --- |
| POST /api/templates | PDF → template metadata |
| POST /api/assets | image or font → asset |
| POST /api/designs | templateId, elements → design |
| PUT /api/designs/:id | elements → design |
| POST /api/jobs | designId, rows → jobId |
| GET /api/jobs/:id | → status, done, failed, errors |
| POST /api/jobs/:id/retry | → requeued count |
| GET /api/jobs/:id/zip | → ZIP stream |
| GET /verify/:certId | → HTML page |

All `/api` routes except auth require a session and check ownership.

## 7. Queue design (Upstash Redis)
Workers cannot host Redis or keep a blocking consumer running, so we use Upstash over HTTP and pull work on a schedule. BullMQ is not used.

| Key | Type | Holds |
| --- | --- | --- |
| `q:pending` | list | certificate IDs |
| `q:processing` | sorted set | ID, scored by lease expiry |
| `q:dead` | list | IDs that failed 3 times |

1. Job creation writes rows to D1 in chunks, then pushes IDs to `q:pending`.
2. A cron trigger runs every minute. The API also starts one small batch with `waitUntil`, to cut the start delay.
3. A Lua script atomically returns expired leases to pending, then moves up to 10 IDs to processing with a 120 s lease.
4. For each ID: skip if already done; otherwise render, `put` to R2 and update D1.
5. Success: remove the ID from processing. Failure: increment attempts, then requeue or move to `q:dead`.
6. The run repeats until it reaches its time budget (start with 50 s and tune).

Delivery is at least once. The R2 key `jobs/{jobId}/{certId}.pdf` makes repeats harmless.

A cron run that fires more than hourly gets limited CPU time (30 s by default), so measure CPU per certificate in phase 1.

## 8. Rendering
- Load the template and fonts once per batch.
- Subset custom fonts and embed images once per document.
- **Bengali:** pdf-lib may misplace vowel signs and conjuncts. Test first. Fallback: shape with `harfbuzzjs` and draw glyph paths.
- Browser preview and consumer call the same `shared/renderer`.

## 9. ZIP
Stream R2 objects through `client-zip` without compression. Never buffer all files (128 MB memory limit). Include `manifest.csv` with certificate IDs and verification links. Refuse the download until the job has finished, and list failed rows in the manifest.

## 10. Security and limits
- Google OAuth, with a signed, HttpOnly, Secure cookie.
- Private R2 bucket. Check file type by content, not extension.
- Zod validation on every input; rate limits on uploads and job creation.
- Escape all row data on the verification page.
- Escape CSV formula characters in `manifest.csv`.
- Daily cron deletes expired files.

## 11. Configuration
`backend/wrangler.jsonc` needs:
- Static assets only if the Worker serves the Astro build: `assets.directory: ../frontend/dist`, with `run_worker_first: ["/api/*", "/verify/*"]`. Disabled while the frontend deploys separately.
- Bindings `DB` (D1) and `FILES` (R2)
- Crons `* * * * *` (queue) and `0 2 * * *` (cleanup)
- `limits.cpu_ms: 300000`
- Secrets: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`

## 12. Testing
- Unit: patterns, coordinate conversion, schemas
- Integration: claim, ack, lease expiry, duplicate delivery
- Visual: rendered PDFs for Bengali text, rotated pages, long names
- Load: 2,000-row batch

## 13. Risks
| Risk | Mitigation |
| --- | --- |
| CPU limit per cron run | Smaller batches, more runs |
| pdf-lib is not actively maintained | Keep it behind the renderer interface |
| Redis and D1 disagree | Cleanup task requeues old pending rows |
