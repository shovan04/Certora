# PRD: Bulk Certificate Generator

Owner: Shovan · Status: Draft v1 · Date: 12 December 2026

## 1. Summary
A web app that turns one PDF template and one Excel or CSV file into many personalised certificates, downloadable as a single ZIP.

## 2. Problem
Making certificates one by one is slow and error-prone. Design tools are not built around data rows, verification or large batches.

## 3. Target users
- Tuition centres, colleges and training institutes
- Workshop, hackathon and event organisers

## 4. Goals (proposed targets)
| Goal | Target |
| --- | --- |
| First batch by a new user | Under 10 minutes |
| 500 certificates generated | Under 10 minutes |
| Failed rows on clean data | Under 1% |
| Preview versus final PDF | No visible difference |

## 5. Main flow
Open the app (a visitor identity cookie is issued automatically) → upload template → upload data →
place and map elements → preview rows → generate → track progress → download ZIP. A recovery link can
move the same visitor (and its data) to another browser.

## 6. Functional requirements
P0 is required for launch. P1 comes after.

| ID | Requirement | Priority |
| --- | --- | --- |
| F1 | Anonymous cookie-based visitor identity (`__Host-visitor`); templates, assets and jobs are owner-scoped. No passwords or accounts in v1. | P0 |
| F2 | Upload a PDF template and choose one page | P0 |
| F3 | Reject encrypted, damaged or oversized PDFs with a clear reason | P0 |
| F4 | Upload `.xlsx` or `.csv` only, with column and row preview | P0 |
| F5 | Canvas with pan, zoom, drag, resize and snap guides | P0 |
| F6 | Elements: text, certificate ID, QR code, and PNG/JPEG images (max 2 MB, decoded before storage, owner-scoped when rendered) | P0 |
| F7 | Text styling: font, size, colour, alignment, auto-shrink | P0 |
| F8 | Value sources: data column, fixed input, pattern, custom link | P0 |
| F9 | Upload custom fonts (TTF, OTF) | P0 |
| F10 | Preview any data row before generating | P0 |
| F11 | Validate all rows and list problems before generating | P0 |
| F12 | Queue-based generation with live progress | P0 |
| F13 | Retry failed rows | P0 |
| F14 | Download all certificates as a ZIP | P0 |
| F15 | Public verification page for each certificate | P0 |
| F16 | Undo, redo and keyboard nudging | P1 |
| F17 | Save and reuse designs | P1 |
| F18 | Revoke a certificate | P1 |
| F19 | Recovery link restores the same visitor (and its data) on another browser; "Forget this device" invalidates the cookie and clears the local draft | P0 |

### Identity and ownership (v1)
- A visitor is identified only by the server-set `__Host-visitor` cookie (HttpOnly, Secure, SameSite=Lax).
- Visitors never send an id in a URL, body or header. Every private query includes the owner id.
- Only SHA-256 hashes of session tokens and recovery keys are stored.
- Private responses are `Cache-Control: private, no-store`; no proof of ownership returns empty or 404.
- Image elements store an owner-scoped asset id; another visitor's asset is never embedded.

### Patterns
| Token | Result |
| --- | --- |
| `{seq:4}` | 0001, 0002 |
| `{rand:6}` | 6 random characters |
| `{YYYY}`, `{MM}` | Year, month |
| `{col:name}` | Value from a column |
| `{cert_id}` | The certificate ID |

### QR content
The default is the verification link. Users can also choose a custom link (tokens allowed) or a random value.

## 7. Non-functional requirements
- English and Bengali text must render correctly.
- Template and data files are private to their owner.
- Generated files are deleted after 30 days.
- The editor targets desktop browsers. The verification page also works on phones.
- Version 1 limits: 2,000 rows per batch, 2 MB template.

## 8. Out of scope for v1
Emailing certificates, teams, payments, template marketplace, multi-page certificates, mobile editor.

## 9. Acceptance criteria
- A 500-row CSV produces 500 correct PDFs in one ZIP.
- A repeated queue delivery never creates a duplicate certificate.
- Scanning a default QR code opens the matching verification page.
- Elements appear in the PDF within 1 pt of their canvas position.

## 10. Open questions
- Is account login (Google/email) needed before v2? v1 ships anonymous, owner-scoped visitor identity with recovery links instead.
- Should the verification page show the recipient's full name?
- Is 30-day retention right? Verification records stay after files are deleted.