# MEMORY: Bulk Certificate Generator (Certora)

> Agent-maintained state log. **Not** product spec: [PRD.md](PRD.md) is *what and why*, [TRD.md](TRD.md) is *how*. This file tracks what actually exists, what was decided, and what is still open.
> **Rule: update this file at the end of every work session** (snapshot, decisions, session log).

**Last updated:** 2026-12-12 · **Updated by:** lead (root agent) · **Phase:** 6 — Full-width editor, working resize, improved navigation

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
| UI Design | ✅ Full-width editor with navbar, working resize using stage coordinates, frosted glass navbar, 2-column jobs layout |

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
- **Full-width layout** - uses entire viewport like Figma
- **Integrated navbar** - Editor has its own navbar with navigation to Home, Editor, Jobs
- Three-column layout with reduced whitespace (w-72 sidebars)
  - **Left sidebar:** Template upload, Data upload, Element palette (compact design)
  - **Center:** Interactive canvas with draggable elements (react-konva)
  - **Right sidebar:** Properties panel, Save/Download actions (compact design)
- PDF upload works end-to-end
- Template dimensions extracted and displayed
- **No default elements** - only added when user clicks element buttons
- Drag-and-drop element placement with selection indicators
- **Working resize functionality** - drag corner handles to resize elements using stage coordinates
- Smaller, more compact UI elements throughout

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

## 7. UI Redesign (Phase 4)

### Design System
- **Font:** Inter (Google Fonts) - clean, professional, highly readable
- **Colors:** Professional navy palette
  - Primary: #1E3A5F (navy blue)
  - Secondary: #2563EB (bright blue)
  - Accent: #059669 (green)
  - Background: #F8FAFC (light gray)
  - Foreground: #0F172A (dark navy)
- **Spacing:** Reduced throughout (4px, 8px, 12px, 16px scale)
- **Border radius:** Smaller (4px, 8px instead of 12px, 16px)

### Editor Improvements
1. **Reduced whitespace:** Sidebars reduced from w-80 to w-72, padding reduced throughout
2. **No default elements:** Canvas starts empty, elements only added when user clicks buttons
3. **Resize functionality:** Four corner handles (tl, tr, bl, br) for resizing elements
4. **Compact UI:** Smaller buttons, inputs, and text throughout
5. **Better visual hierarchy:** Clearer separation between sections

### Page Updates
- **Home page:** Updated with new color palette and reduced spacing
- **Jobs page:** Compact job cards with smaller status badges and progress bars
- **Verify page:** Smaller verification card with reduced padding
- **Base layout:** Compact navigation with smaller text and padding

### Technical Changes
- Updated `global.css` with new design tokens
- All pages use semantic color tokens (primary, muted, accent, etc.)
- Editor component completely rewritten with resize state management
- All TypeScript errors fixed (user authentication checks)


---

## 8. UI Polish (Phase 5)

### Editor Improvements
1. **Full-width layout** - Editor page now uses entire viewport without BaseLayout wrapper
2. **Fixed resize functionality** - Corner handles now properly resize elements using stage.getPointerPosition()
3. **Stage reference** - Added stageRef to track pointer position accurately during resize

### Navbar Improvements
- **Selected state** - Active nav item now has primary background with white text
- **Inactive state** - Other nav items are muted grey, only highlight on hover
- **Better visual hierarchy** - Clear distinction between active and inactive states

### Homepage Redesign
1. **Visual background elements** - Added certificate-related SVG patterns (document, lock, shield icons)
2. **Gradient blurs** - Added subtle background blurs for depth
3. **Better card design** - Feature cards use colored icon backgrounds (primary/accent)
4. **2x2 grid for "How it works"** - Changed from vertical list to grid layout for better space usage
5. **CTA section** - Added call-to-action section at bottom with primary background
6. **Professional spacing** - Consistent spacing throughout (mt-24 between sections)

### Technical Changes
- Editor page now standalone (no BaseLayout wrapper)
- Resize uses stage coordinates instead of client coordinates
- Navbar uses primary color for selected state
- Homepage has visual depth with background patterns


---

## 9. UI Navigation & Layout (Phase 6)

### Editor Improvements
1. **Integrated navbar** - Editor now has its own navbar at the top with navigation links
2. **Navigation links** - Home, Editor, Jobs links in the navbar for easy navigation
3. **Save/Download buttons** - Moved to navbar for better accessibility
4. **Full-width layout** - Editor uses entire viewport without BaseLayout wrapper
5. **Stage-based resize** - Resize uses stage.getPointerPosition() for accurate coordinates

### Navbar Improvements
- **Frosted glass effect** - Backdrop blur with semi-transparent background (bg-card/70 backdrop-blur-xl)
- **Text-only highlighting** - Selected nav item has bold text, no background color
- **Inactive state** - Other nav items are muted grey, only highlight on hover
- **Consistent across pages** - Same navbar style on all pages

### Jobs Page Improvements
- **2-column grid layout** - Jobs now display in 2 columns (sm:grid-cols-2)
- **Compact cards** - Smaller text and spacing for better space usage
- **4 jobs per page** - Can fit more jobs on screen
- **Responsive** - Falls back to 1 column on mobile

### Technical Changes
- Editor page has integrated navbar with navigation
- Resize uses stage coordinates instead of client coordinates
- Navbar uses frosted glass effect (backdrop-blur-xl)
- Jobs page uses grid layout for 2-column display

---

## 10. Session log

| Date | Agent | What happened |
| --- | --- | --- |
| 2026-12-12 | lead | Read all four docs, catalogued conflicts A–D and gaps, wrote initial MEMORY.md. No code. |
| 2026-12-12 | lead | Scaffolded the workspace: pnpm monorepo, installed dependencies, built backend layered tree + Hono entry, Astro pages/islands, shared patterns/coordinates/renderer schemas, Prisma schema + D1 migration. All verified. |
| 2026-12-12 | lead | Simplified scope: removed auth, removed image upload, redesigned frontend UI with clean minimal design, created `.env` file. |
| 2026-12-12 | lead | Fixed backend PDF upload: created templates/assets controllers and routes, mock user middleware, fixed form data parsing, created mock user in database. Redesigned UI with Apple-like minimalism (SF Pro typography, rounded corners, subtle colors, lots of whitespace). All pages and API endpoints verified working. |
| 2026-12-12 | lead | Homepage rebuilt to premium editorial spec: new `frontend/src/styles/home.css` design system (ivory/parchment/ink/mist/navy/lavender tokens, Fraunces + Inter + Pinyon Script) and five scoped components in `frontend/src/components/home/` (Header, Hero, Features, Steps, CallToAction). Hero has CSS/SVG certificate preview (-5deg, double gold-grey border, laurel+cap emblem, script name, signature) with floating glass chips and lavender glow; 4 feature cards with per-card decorations; horizontal 4-step timeline (vertical <1024px); navy CTA panel with orbit arcs. Scroll reveal + float animations respect prefers-reduced-motion; no-JS fallback keeps content visible. BaseLayout/global.css and editor/jobs/verify routes untouched. `pnpm typecheck` 0 errors, `pnpm build` 4 pages, all routes 200 on dev server. |
| 2026-12-12 | lead | Homepage polish round: installed `border-beam@1.4.1` (pnpm, user-requested) and wrapped the hero pill in a `BorderBeam` React island (size md, colorful, strength 0.7, theme light). Added animated gradient-waves background (3 blurred drifting radial waves + ivory blend fade), Apple frosted-glass navbar (saturate(180%) blur(20px), hairline, active underline), contrast fixes (mist #5f6673, cert small text #6f6852), removed trust-avatar row, replaced Pinyon Script with JetBrains Mono 700 (cert name/signature, step numbers, footer labels), premium gradient-hairline card surface on feature cards + CTA ring, footer-13-style footer (columns, status dot, giant gradient wordmark). Reveal failsafe (1.5s) + noscript fallback so text can never stay hidden. shadcn CLI NOT run: no components.json, AGENTS forbids ShadCN, aicanvas item needs framer-motion + wrong nav links; reactbits-pro registry 404 for card-3/footer-13 — equivalents built natively. typecheck 0 errors, build 4 pages, all routes 200. |
| 2026-12-12 | lead | Root-caused invisible UI: Tailwind v4 tree-shook all @theme tokens (no :root block emitted), so every var() color/font in home.css resolved to nothing (white-on-transparent buttons, invisible "01"). Rewrote home.css with literal hex/font values only. Floating rounded glass navbar pill; solid navy Get Started + white/navy View Jobs; removed the two curved SVG lines over the certificate; whole homepage now JetBrains Mono (400/500/700); stronger smooth animated gradient waves; step 01 navy/white bold; CTA "Ready to get started?" moved inside footer; giant footer wordmark removed. typecheck 0 errors, build 4 pages, routes 200, 0 var() leftovers in built CSS. |
| 2026-12-13 | lead | Completed the editor redesign. The prior session left a full `components/editor/` module set (model.ts, store.ts, ui.tsx, TopBar, LeftPanel, Inspector, CanvasStage) and `styles/editor.css` but they were unwired — `Editor.tsx` was still the old 929-line monolith and `editor.astro` did not load the new CSS. Fixed 4 type errors (ElementBody/TextBody prop mismatch, Inspector sourceMode typing, bogus "image" comparison), wrote a thin `Editor.tsx` shell composing TopBar + collapsible LeftPanel (with reopen rail) + CanvasStage + Inspector, plus global shortcuts (arrows nudge 1/10pt, Delete, Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, Esc, typing-target guard) and toasts. Restored `global.css` import in editor.astro (critical: without it the page lost all Tailwind utilities) alongside `editor.css` + Newsreader/Inter fonts. Repaired a broken pnpm virtual store via `pnpm install` (pdf-lib/vitest symlinks). Verified: typecheck 0 errors, 21 tests pass, build 4 pages, both CSS bundles and Editor JS island referenced by `/editor`, arbitrary utilities (`w-[300px]`, `bg-[#fffefb]`) emitted. Note: no browser tool this session, so 1280/1440 overflow was reasoned statically (300+300 fixed + `min-w-0 flex-1`), not visually captured. |
| 2026-12-13 | lead | Fixed "The server returned an unreadable response" on template upload. Root cause: the Astro dev proxy had no backend behind it (wrangler dev/workerd was not running → 502), plus Vite served "504 Outdated Optimize Dep" from a stale dep cache after installing lucide-react/zustand/border-beam mid-session. Killed the orphaned Astro PID, cleared `frontend/node_modules/.vite`, restarted `pnpm dev` with the XDG env; verified proxy `/api/health` 200 and a real multipart template upload returns 201. Also made `readEnvelope` in the editor store report 502/504 as "The API is unreachable. Is the backend (wrangler dev) running?" instead of an unreadable-response. typecheck 0 errors, build 4 pages. |
| 2026-12-13 | lead | Redesigned the Jobs page per spec: new `frontend/src/pages/jobs.astro` (ivory #fbf6ee + paper grain, reuses home `Header` with Jobs active and the scroll sentinel), `styles/jobs.css` (gold-ruled 4-stat strip, underline tabs, 16px-radius rows, gold shimmer bar, 5 status badges, drawer, skeleton/empty/error states, <=900px stacking, <=640px layout), and a React island `components/jobs/JobsApp.tsx` with tabs/search, 3s polling only while pending/processing and paused on hidden tabs, right-side details drawer (summary, progress, rows table, failed-only filter, copy verify link), retry with disable + toast, and ZIP action. Mock data lives in `components/jobs/mock.ts` behind `lib/jobs-api.ts` (`JOBS_API_MOCK = true`) because TRD has no list route. **Proposed GET /api/jobs and awaiting approval**; detail/retry/ZIP helpers already target TRD §6 paths. QA: `?state=empty|loading|error` forces those states. Verified typecheck 0 errors, build 4 pages, /jobs 200, bundle contains every status/state string, media queries emit `width<=900px`/`width<=640px`. No browser tool, so 390px was reasoned from the CSS (no fixed widths beyond 300/440 drawers, tabs scroll internally). |
| 2026-12-13 | lead | Added GitHub Actions frontend pipeline `.github/workflows/deploy-frontend.yml`: three chained jobs — `test` (pnpm install --frozen-lockfile, `pnpm typecheck`, `pnpm test`), `build` (`pnpm build` → upload `frontend/dist` artifact), `deploy` (Cloudflare Pages via `cloudflare/wrangler-action@v3`, `pages deploy frontend/dist --project-name=<CF_PAGES_PROJECT|certora> --branch=<ref>`). Triggers: push/PR to `main` + workflow_dispatch; deploy runs only on `main` (PRs stop after build). Requires secrets `CLOUDFLARE_API_TOKEN` (Pages:Edit + Account:Read) and `CLOUDFLARE_ACCOUNT_ID`; optional repo variable `CF_PAGES_PROJECT`. Includes a credential preflight with an actionable error, a non-fatal pages.dev smoke test, pnpm/Node caching, and a concurrency group. Validated YAML with Ruby, verified all three stages pass locally (typecheck 0 errors, 21 tests, 4-page build, `_redirects` in dist). Remote default branch is `main`; local work is on `home-page-redesign`, so it must be merged/PR'd for the pipeline to trigger. |
| 2026-12-13 | lead | Wired the frontend custom domain `certora.shovan04.in` (zone `shovan04.in` is in the same Cloudflare account). Could not attach it from this environment — wrangler is unauthenticated locally and no Cloudflare credentials exist here — so added `.github/workflows/setup-frontend-domain.yml` (manual dispatch; idempotently creates the Pages project `certora` and POSTs the custom domain via the Cloudflare API using the CI secrets; prints status + DNS guidance). It needs the token to also hold Zone·DNS Edit + Zone·Read for auto-CNAME. Updated `deploy-frontend.yml`: smoke test now targets `https://certora.shovan04.in` via optional var `CF_PAGES_DOMAIN` and falls back to the pages.dev URL with a warning; header documents the domain and permissions. Replaced all hardcoded `certora.app` URLs with the new host (editor verify-link resolver, Inspector custom link, verify-page placeholder) and regenerated the homepage decorative QR: it was a real EC-M encoding of the old URL at 29×29, the 50-char new URL needs 33×33, so the SVG viewBox/rect and label were updated. Verified: typecheck 0 errors, build 4 pages, 0 `certora.app` references in dist, new domain present in index/verify/Editor bundle, `_redirects` intact, both workflows' YAML + every `run:` block validated (bash -n). **Open:** `/api/*` on the custom domain still needs routing to the backend Worker (Worker route `certora.shovan04.in/api/*`), because Pages is static-only; the backend Worker is not deployed yet. |
| 2026-12-13 | lead | Reworked the frontend pipeline so the subdomain is plain workflow config (per owner's env-block preference): `deploy-frontend.yml` now has a top-level `env:` block — `NODE_VERSION`, `FRONTEND_DIR: frontend`, `ARTIFACT_NAME: certora-frontend-build`, `PAGES_PROJECT: certora`, `APPLICATION_DOMAIN: certora.shovan04.in`, `PRODUCTION_BRANCH: main` — and all steps reference it. The deploy job now also *ensures* the Pages project exists and *attaches* `APPLICATION_DOMAIN` idempotently (Cloudflare API via the CI token; permission failure downgrades to a warning so a deploy never fails over DNS scope), then deploys and smoke-tests `https://$APPLICATION_DOMAIN`. Deleted the separate `setup-frontend-domain.yml` — one source of truth. Validated: YAML parses, chain test→build→deploy, all `run:` blocks pass `bash -n`, heredoc JSON payloads parse. Token needs Pages:Edit + Account Settings:Read + Zone·DNS:Edit + Zone·Read for automatic subdomain creation. |
| 2026-12-13 | lead | Audited the owner's Cloudflare token ("Entire Shovan's Personal account") against what the full project needs. Documented in `docs/cloudflare-permissions.md`: frontend Pages deploy only needs Pages:Edit (+ Account Settings:Read recommended); the subdomain CNAME needs Zone·DNS:Edit + Zone·Read; backend needs D1:Edit and Zone·Workers Routes:Edit for a `certora.shovan04.in/api/*` route. Present in their token: Pages R/W, Workers Edit/Read, R2 Edit/Read (R2 not in the printed list but comes with Workers R2 Storage rows shown as R2 Read/Edit — actually listed as Workers R2 Storage). Missing: Account Settings:Read, D1:Edit, Zone:Read, DNS:Edit, Workers Routes:Edit. Containers / Builds Configuration / Custom Pages / Access perms are unused and can be dropped. Also removed `environment.url` from the deploy job (env context not reliable there) so the workflow validates; YAML + all `run:` blocks revalidated. |
| 2026-12-14 | lead | Removed the entire Jobs surface from the frontend per owner request (no mock data; testing against real servers). Deleted `frontend/src/pages/jobs.astro`, `styles/jobs.css`, `lib/jobs-api.ts`, `components/jobs/` (JobsApp + mock). Stripped Jobs from home Header/Footer/Hero, BaseLayout nav, editor TopBar nav, and the restore "open Jobs" link. Editor Generate no longer redirects to /jobs — it saves the design and toasts instead. Backend untouched (it never had jobs routes). Verified: grep shows zero jobs references in src, typecheck 0 errors, build 4 pages (no /jobs route), live /jobs returns 404, home+editor serve zero /jobs links, API health OK. |
| 2026-12-14 | lead | Fixed two regressions from adding CSP: (1) home/editor returned `FailedToLoadModuleSSR` because pages were patched to import `lib/csp.ts` before that file existed, so Vite cached a module-load failure — cleared `frontend/node_modules/.vite` and restarted both dev servers; (2) dev CSP blocked Vite/React `blob:` scripts — CSP now comes from `frontend/src/lib/csp.ts` (`csp(import.meta.env.DEV)`): dev adds `blob:` to script-src, production stays strict (verified: built HTML has no blob:). CSP meta moved to the top of <head> on all four pages. Also fixed the 500 on template upload: `hono/csrf` threw an `HTTPException` the error handler didn't map (now returns a clean 403 JSON envelope), and the Astro dev proxy rewrites the upstream origin so CSRF now accepts a loopback Origin when the Worker itself is served on loopback (evil origin and missing Origin still 403). Verified live: upload → 201 + `__Host-visitor` cookie, per-visitor isolation (A sees 1, B 0), anonymous list [], `Cache-Control: private, no-store`; typecheck 0 errors, 27 tests pass (incl. isolation), build 4 pages, all pages 200. |
| 2026-12-14 | lead | Corrected two mistakes: (1) a stray literal `/>` rendered at the top of every page — my earlier CSP edit removed 3 lines of a 4-line `<meta` block, leaving an orphan `/>`; removed the orphan from BaseLayout/index/restore/editor (verify.astro's `/>` is a legitimate multi-line input closer). (2) I had deleted the whole Jobs page when the owner only wanted the mock data gone — restored `jobs.astro`, `styles/jobs.css`, `components/jobs/` and `lib/jobs-api.ts` from git, then deleted **only** `mock.ts` and rewired to real data: new `components/jobs/types.ts`, mock-free `lib/jobs-api.ts` (list/detail/retry/zip → `/api/jobs*`), and removed `JOBS_API_MOCK` branches from JobsApp. Added real backend `GET /api/jobs` + `GET /api/jobs/:id` (routes/controller/repository with Prisma; visitor-scoped, counts derived from Certificate statuses, name from designSnapshot, expired/attention derivation). Restored Jobs in Header/Footer/BaseLayout/Hero and editor TopBar (Generate redirects to /jobs again) plus restore-page link. Verified: no stray `/>` text on any page, no mock names in dist, JobsApp chunk references `/api/jobs`, /jobs 200, anonymous `/api/jobs` → `[]` (200), `/api/jobs/:id` → 404, typecheck 0 errors, 27 tests pass, build 5 pages. NOTE: backend dev server was restarted by me only (`pnpm --filter @certora/backend dev`); the owner's Astro server on :4321 was left untouched. Retry/ZIP endpoints are still unimplemented (buttons unreachable until jobs can be created). |
| 2026-12-14 | lead | Implemented job processing end to end. **Shared renderer** (`shared/src/renderer/certificate.ts`): `createCertificateRenderer(templateBytes, pageIndex)` loads the template once, copies the page per certificate, draws text/certId/QR with real fonts (Helvetica/Times/Courier + bold), auto-shrink, alignment, colour, rotation/crop-aware coordinates via `canvasToPdfRect`, deterministic seeded pattern/random values, verify links to `certora.shovan04.in`. **Schema** `shared/src/schemas/job.schema.ts` (`createJobSchema`, certificate element wire format, `MAX_INLINE_ROWS = 500`). **Backend**: `POST /api/jobs` (visitor-scoped, validates template ownership, creates Job + Certificates, returns 202, renders via `executionCtx.waitUntil(processJob)`), `POST /api/jobs/:id/retry` (requeues failed rows, 202), `GET /api/jobs/:id/zip` (409 until finished; streams R2 PDFs + manifest.csv through `client-zip`, sets attachment headers, 404 for other visitors). `processJob` is idempotent (only pending rows), stores PDFs at `jobs/{jobId}/{certId}.pdf`, marks failures per row, sets job completed. **Editor**: store `startBatch()` POSTs template/elements/rows/designName; Save **and** Generate both call it and redirect to /jobs; mock `saveDesign` gone. Verified live e2e: upload → 202 job (3 rows) → completed ~1s → ZIP 200 with 3 valid PDFs + manifest; text extraction confirms "Ada Lovelace" and generated cert ID inside the PDF; 20-row batch → 20/20 done, ZIP 21 files; retry returns requeued:0; unauth ZIP 404; renderer tests cover text/QR/certId, rotated page, determinism. Limits: inline ≤500 rows (queue later), image elements skipped (no asset pipeline), expired-file cleanup not yet implemented. 0 TS errors, 30 tests pass, build 5 pages. |
| 2026-12-14 | lead | Implemented the seven-item fix guide. (1) **Indic fonts**: bundled Noto Sans Bengali/Devanagari Regular+Bold TTFs (`backend/assets/fonts`, wrangler Data rule, `*.ttf`d.ts); renderer splits text into script runs and embeds the matching font with fontkit. Critical fix: `@pdf-lib/fontkit`'s shaper needs `regenerator-runtime/runtime` imported first (added dep) or it throws `regeneratorRuntime is not defined`. Shaping verified at glyph level: conjuncts form, 0 .notdef, pre-base matras first (no HarfBuzz needed). (2) **Isolation tests**: visitor B gets 404 on A's job detail/zip/retry, B's list omits A, B cannot create a job with A's template — automated. (3) **Manifest**: single guarded `csvCell` incl. tab/CR + UTF-8 BOM (verified EF BB BF). (4) **Cert IDs**: `CERT-2026-0001-D8T68HZ8` (32-char alphabet, no 0/O/1/I/_/-). (5) **Queue**: Upstash chunked queue (25/chunk, lease 120s, 3 tries, dead list, reap) + cron drain(8) + finalize-only-when-no-pending + retry re-enqueues all pending; inline waitUntil fallback when creds absent. (6) **Images**: owner-checked asset resolver, magic-byte PNG/JPEG, embedPng/embedJpg once per batch, scaled; other visitors' assets skipped. (7) **Expiry**: daily cron deletes R2 under jobs/{jobId}/, nulls r2Key, marks expired; ZIP returns 410 GONE. Also pinned backend dev port 8787 and fixed wrangler rule fallthrough. Verified: 24 shared + 13 backend tests pass (Indic render, image embed, cross-visitor jobs, cleanup, 410), 0 TS errors, build 5 pages; live e2e — 4-row Bengali/Hindi batch all done, extracted text shows shaped conjuncts, readable IDs, BOM manifest; 300-row batch completed < 1s with 300-PDF ZIP. |
| 2026-12-14 | lead | Connected the project to the owner's Upstash Redis database "Certora" (`intent-stallion-254142.upstash.io`, id `be6e36c9-…`). The Upstash MCP server and `upstash-redis-js`/`upstash-ratelimit-js` skills are **not available** in this session (no MCP client config/CLI, skills unknown), so I fetched https://upstash.com/get-started.md and followed the SDK guidance manually; no global client config was modified. Credentials were already pasted into `.env` (quoted, plus two stray lines): validated with a real `PING` → PONG (DB empty), normalised the file, and mirrored values into `backend/.dev.vars` (what wrangler dev actually reads; gitignored). New `backend/src/lib/redis.ts`: `readRedisConfig`, `createRedisClient`, `createRedis(env,{raw})`, cached `getRedis(env)`. Queue now uses the raw client; health pings through the shared client (`redis: up`, environment `development`); rate limiting upgraded to `@upstash/ratelimit` sliding window on Redis with the old in-memory limiter as fallback. Tests are isolated from the real DB (blanked Upstash bindings in `vitest.config.ts`), so `pnpm test` stays deterministic. Verified live: 60-row job completed entirely through Redis chunks (queue/busy/dead/tries all 0 afterwards), rate-limit keys `certora:rl:<path>:<ip>` present, and the 21st rapid POST returned 429. Local cron trigger works at `/cdn-cgi/local/scheduled`. |

