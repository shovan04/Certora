# MEMORY: Bulk Certificate Generator (Certora)

> Agent-maintained state log. **Not** product spec: [PRD.md](PRD.md) is *what and why*, [TRD.md](TRD.md) is *how*. This file tracks what actually exists, what was decided, and what is still open.
> **Rule: update this file at the end of every work session** (snapshot, decisions, session log).

**Last updated:** 2026-12-12 · **Updated by:** lead (root agent) · **Phase:** 3 — backend working, Apple-like UI complete

---

## 1. Snapshot

| Item | State |
| --- | --- |
| Layout | `frontend/` (Astro), `backend/` (Hono Worker), `shared/` (workspace package) |
| Dependencies | Installed: 555 packages, 4 workspace projects |
| Typecheck | ✅ `pnpm typecheck` — 0 errors in all 3 packages |
| Tests | ✅ `pnpm test` — 19 shared unit tests + 2 Worker integration tests |
| Frontend build | ✅ `pnpm build` → `frontend/dist` (4 pages, client islands bundled) |
| Dev servers | ✅ `pnpm dev` — Astro on `localhost:4321`, Worker on `127.0.0.1:8787`, `/api` proxy verified |
| D1 local DB | ✅ migration `0001_init.sql` applied (8 tables) |
| Prisma client | ✅ generated to `backend/src/generated/prisma` |
| Git | ✅ initialised, initial commit |
| Backend API | ✅ working — templates upload, list, health endpoints |
| Auth | ❌ removed (anonymous access with mock user) |
| Image upload | ❌ removed (text, cert ID, QR elements only) |
| UI Design | ✅ Apple-like minimalism — clean, premium, modern |

---

## 2. The idea

One PDF template + one Excel/CSV file → many personalised certificates, generated in a background queue, downloaded as one ZIP.

**v1 scope (current):**
- No authentication (anonymous access with mock user)
- No image upload (text, certificate ID, and QR elements only)
- Frontend-first approach: clean, minimal Apple-like UI
- Backend working: PDF upload, template storage, element placement

Flow: upload PDF and pick a page → upload `.xlsx`/`.csv` → drag elements (text, cert ID, QR) on a canvas and bind to a column / fixed value / pattern → preview a row → generate with live progress → retry failures → download ZIP → each certificate has a public `/verify/:certId` page.

---

## 3. Backend API (working)

### Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check with D1 and Redis status |
| POST | `/api/templates` | Upload PDF template (multipart/form-data) |
| GET | `/api/templates` | List user's templates |
| POST | `/api/assets` | Upload font/image asset (multipart/form-data) |
| GET | `/api/assets` | List user's assets |

### Mock User

Since auth is disabled, all requests use a mock user:
- ID: `dev-user-001`
- Email: `dev@example.com`
- Name: `Development User`

The user is created in the database on first run.

### File Storage

- Templates: stored in R2 bucket at `templates/{filename}-{id}.pdf`
- Assets: stored in R2 bucket at `assets/{kind}/{filename}-{id}`
- Metadata: stored in D1 database (`templates` and `assets` tables)

---

## 4. Frontend Pages (v1)

### Home page (`/`)
- Apple-like hero section with large typography
- Three feature cards with icons
- Step-by-step "How it works" section
- Clean, minimal design with lots of whitespace

### Editor page (`/editor`)
- Three-column layout:
  - **Left sidebar:** Template upload, Data upload, Element palette
  - **Center:** Interactive canvas with draggable elements (react-konva)
  - **Right sidebar:** Properties panel, Generate/Download actions
- PDF upload works end-to-end
- Template dimensions extracted and displayed
- Default elements added based on template size
- Drag-and-drop element placement with selection indicators

### Jobs page (`/jobs`)
- List of generation jobs with status badges
- Progress bars with percentage
- Download ZIP and Retry Failed actions
- Empty state with call-to-action

### Verify page (`/verify?id=CERT-001`)
- Public certificate verification page
- Shows certificate ID, recipient name, course, issued date
- Success/failure states with appropriate styling
- No authentication required

---

## 5. UI Design (Apple-like)

### Design Principles
- **Minimalism:** Lots of whitespace, focus on content
- **Typography:** SF Pro Display, large headings, clean hierarchy
- **Colors:** Mostly black, white, grays with blue accent (#0071e3)
- **Components:** Rounded corners (2xl, 3xl), subtle borders, no heavy shadows
- **Buttons:** Pill-shaped (rounded-full), subtle hover/active states
- **Cards:** Rounded-2xl/3xl, light borders, no heavy backgrounds

### Color Palette
- Brand: #0071e3 (Apple blue)
- Text: #1d1d1f (near black)
- Text secondary: #6e6e73 (gray)
- Text muted: #86868b (light gray)
- Surface: #ffffff (white)
- Surface secondary: #f5f5f7 (light gray)
- Border: #d2d2d7 (gray)

### Typography
- Font family: -apple-system, BlinkMacSystemFont, "SF Pro Display"
- Headings: text-4xl to text-7xl, font-semibold, tracking-tight
- Body: text-sm to text-xl, font-normal
- Labels: text-xs, font-medium, uppercase tracking-wide

---

## 6. Environment variables

`.env` file created with required keys:
```
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
ENVIRONMENT=development
```

Fill in your Upstash Redis credentials when ready to test the queue.

---

## 7. Verified commands

```bash
pnpm install                      # 555 packages installed
pnpm typecheck                    # 0 errors in all 3 packages
pnpm test                         # 19 shared + 2 Worker tests pass
pnpm build                        # frontend/dist with client islands
pnpm dev                          # both servers running
pnpm db:migrate                   # 0001_init.sql applied
pnpm db:generate                  # Prisma client generated
```

### API Tests

```bash
# Upload PDF template
curl -X POST http://localhost:4321/api/templates \
  -F "file=@/tmp/test-certificate.pdf" \
  -F "page=0"

# Response:
{"success":true,"data":{"id":"lhYFzhvLDIxOgc-qJ2PZ4","page":0,"width":612,"height":792,"rotation":0,"pageCount":1}}

# List templates
curl http://localhost:4321/api/templates

# Response:
{"success":true,"data":[{"id":"lhYFzhvLDIxOgc-qJ2PZ4","page":0,"width":612,"height":792,"rotation":0,"createdAt":"2026-12-12T06:31:05.895Z"}]}
```

---

## 8. Open decisions and gaps ⚠️

1. **Queue technology (blocking phase 4).** TRD/AGENTS = Upstash Redis pull queue on cron; Base Plan = Cloudflare Queues push consumer. Resolve before writing the drain loop.
2. **Deployment topology.** One Worker serving `frontend/dist` vs Pages + API Worker.
3. **Image elements** — removed from v1 scope, but TRD's `ElementSource` union still has no variant for image from data column.
4. **Dashboard APIs missing** — no list/delete routes for designs/jobs.
5. **`revokedAt` is in the v1 schema but revoke is P1** — verification page behaviour undecided.
6. **Rate-limit numbers** for uploads/job creation are unspecified.

---

## 9. Next steps

1. **Fill in `.env`** with Upstash Redis credentials.
2. **Bengali/PDF spike (phase 1):** real conjunct/vowel-sign names, rotated page, crop box; compare pdf-lib text vs HarfBuzz glyph-path fallback.
3. Resolve queue + deployment topology.
4. Implement data upload (CSV/Excel) and parsing.
5. Implement element binding to data columns/patterns.
6. Implement job creation and queue drain.
7. Implement ZIP download and verification page backend.
8. Add design and job list endpoints.

---

## 10. Session log

| Date | Agent | What happened |
| --- | --- | --- |
| 2026-12-12 | lead | Read all four docs, catalogued conflicts A–D and gaps, wrote initial MEMORY.md. No code. |
| 2026-12-12 | lead | Scaffolded the workspace: pnpm monorepo, installed dependencies, built backend layered tree + Hono entry, Astro pages/islands, shared patterns/coordinates/renderer schemas, Prisma schema + D1 migration. All verified. |
| 2026-12-12 | lead | Simplified scope: removed auth, removed image upload, redesigned frontend UI with clean minimal design, created `.env` file. |
| 2026-12-12 | lead | Fixed backend PDF upload: created templates/assets controllers and routes, mock user middleware, fixed form data parsing, created mock user in database. Redesigned UI with Apple-like minimalism (SF Pro typography, rounded corners, subtle colors, lots of whitespace). All pages and API endpoints verified working. |
