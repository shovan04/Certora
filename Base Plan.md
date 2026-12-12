# Bulk Certificate Generator: Project Plan

Prepared for Shovan · 12 December 2026

## What we are building

A web app where a user uploads a PDF template and an Excel or CSV file, places fields on a Figma-like canvas, generates all certificates through a queue, and downloads them as one ZIP.

Two decisions shape the plan:

- **Deploy as one Worker with static assets, not Pages plus a separate Worker.** Cloudflare now recommends this for new projects. You get one repo, one deploy and no CORS setup.
- **Budget for Workers Paid ($5/month minimum).** Workers Free allows only 10 ms of CPU per invocation, which PDF generation is very likely to exceed.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS |
| Canvas | react-konva for drag, resize, snap, pan and zoom |
| Template preview | pdf.js, rendered as the canvas background |
| Data parsing | SheetJS (Excel) and Papa Parse (CSV), in the browser |
| API | Hono on Workers |
| Database | D1 with Prisma |
| Files | R2 (templates, fonts, images, PDFs, ZIPs) |
| Jobs | Cloudflare Queues |
| PDF and QR | pdf-lib, fontkit, a QR matrix library |
| Tooling | pnpm, Wrangler |

## How it works

1. The user uploads a PDF and picks the page to use. The file goes to R2.
2. The user uploads Excel or CSV. The browser parses it and shows the columns and a preview.
3. The user drags elements onto the canvas and binds each one to a value.
4. The user previews any row, then clicks Generate.
5. The API validates the rows, assigns certificate IDs, saves everything to D1 and sends small messages to the queue.
6. The queue consumer builds each PDF, stores it in R2 and updates progress.
7. When the job finishes, the user downloads the ZIP.

## Editor

Elements: text, image, certificate ID and QR code.

Each element takes its value from one of these sources:

| Source | Example |
| --- | --- |
| Data column | The `name` column |
| Fixed input | `Web Development Workshop` |
| Pattern | `CERT-{YYYY}-{seq:4}` or `{rand:8}` |
| Link (QR) | `https://yourdomain.com/verify/{cert_id}` |

For images, a data column holds a file name that matches an uploaded image.

Store positions and sizes in PDF points, not screen pixels, so zoom never changes the output. PDF coordinates start at the bottom left and the canvas starts at the top left, so write one conversion function and test it with rotated and cropped pages.

Add these early: auto-shrink for long names, text alignment, snap guides, undo and redo, and keyboard nudging.

For QR codes, make a verification page the default instead of a random value. Scanning then proves the certificate is genuine.

## Data model

| Table | Main fields |
| --- | --- |
| users | id, email |
| templates | id, user\_id, r2\_key, page, width, height |
| designs | id, template\_id, elements (JSON) |
| jobs | id, design\_snapshot, status, total, done, failed, zip\_key |
| certificates | id, job\_id, cert\_id (unique), row\_data (JSON), status, r2\_key, error |

Snapshot the design into the job so later edits do not change a running batch.

## API

| Route | Purpose |
| --- | --- |
| POST /api/templates | Upload a template |
| POST /api/assets | Upload images and fonts |
| PUT /api/designs/:id | Save the canvas |
| POST /api/jobs | Create a batch |
| GET /api/jobs/:id | Progress and errors |
| POST /api/jobs/:id/retry | Retry failed rows |
| GET /api/jobs/:id/zip | Download the ZIP |
| GET /verify/:certId | Public verification page |

## Queue and ZIP

- Send certificate IDs in the messages, not row data or files. A message is capped at 128 KB, and one `sendBatch` call takes up to 100 messages.
- Start the consumer with batches of 10. Load the template and fonts once per batch.
- Queues can deliver a message more than once. Use a fixed R2 key per certificate and count progress from row statuses, so a repeat is harmless.
- Retry a failed message a few times, then send it to a dead-letter queue and show the row error in the UI.
- Stream the ZIP from R2 without compression. A Worker has 128 MB of memory, so never hold all the PDFs at once. For very large jobs, split the ZIP into parts.

The free plan includes 10,000 queue operations a day. A message usually costs three, so that is about 3,300 certificates a day before retries. Paid includes 1,000,000 operations a month.

## Risks to test first

- **Bengali and other Indic text.** pdf-lib can misplace vowel signs and conjuncts. Test real Bengali names in week one. If they render wrongly, shape the text with HarfBuzz (WASM) and draw the glyphs as paths.
- **"Any PDF".** Encrypted or damaged files will fail. Reject them at upload with a clear message.
- **Large templates.** Every certificate copies the template, so a 10 MB file across 1,000 rows is about 10 GB. Set a template size limit of around 2 MB at first.
- **Personal data.** Keep R2 private, check ownership on every route, and delete generated files after a set period. The verification page should show only what is needed.

## Build phases

Estimates assume part-time work by one person.

| Phase | Deliverable | Time |
| --- | --- | --- |
| 1. Proof | One Worker generates one PDF with Bengali text and a QR | 1 week |
| 2. Editor | Upload, canvas, drag, resize, save | 2 weeks |
| 3. Data | Excel and CSV import, mapping, patterns, row preview | 1 week |
| 4. Bulk | D1 jobs, queue consumer, progress, retries | 2 weeks |
| 5. Delivery | ZIP download and verification page | 1 week |
| 6. Launch | Login, limits, cleanup job, error handling | 1 week |

## Folder layout

```
src/
  client/    editor, data import, job pages
  worker/    Hono routes, queue consumer
  shared/    element types, patterns, coordinates, PDF renderer
prisma/      schema
migrations/  D1 SQL
wrangler.jsonc
```

Putting the renderer in `shared` lets the browser preview and the queue consumer use the same code, so the preview matches the final PDF.

## Not in the first version

Emailing certificates, team accounts, a template gallery and payments.
