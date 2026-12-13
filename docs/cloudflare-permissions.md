# Cloudflare token permissions for Certora

One API token can deploy the whole project. Scope it to **your account** and the
**`shovan04.in` zone** (not "All accounts"), and give it a short expiry.

## Summary

| Permission | Scope | Needed for | Status in current token |
| --- | --- | --- | --- |
| Cloudflare Pages: Edit | Account | Frontend deploy, Pages project, custom domain | ✅ present |
| Cloudflare Pages: Read | Account | Listing projects in CI | ✅ present |
| Workers Scripts: Edit (`Workers: Edit`) | Account | Backend Worker deploy | ✅ present |
| Workers Scripts: Read | Account | `wrangler whoami`, deploy checks | ✅ present |
| Workers R2 Storage: Edit | Account | Create bucket, list objects in CI | ✅ present |
| Workers R2 Storage: Read | Account | Verify buckets in CI | ✅ present |
| **Account Settings: Read** | Account | Token/account checks; some API calls resolve account metadata | ❌ **add** |
| **D1: Edit** | Account | `wrangler d1 create`, `d1 migrations apply --remote`, seeding | ❌ **add** |
| **Zone: Read** | Zone `shovan04.in` | Resolve the zone when attaching a custom domain / route | ❌ **add** |
| **DNS: Edit** | Zone `shovan04.in` | Auto-create the `certora` CNAME for the Pages subdomain | ❌ **add** |
| **Workers Routes: Edit** | Zone `shovan04.in` | Route `certora.shovan04.in/api/*` to the backend Worker | ❌ **add** |

Everything else in the current token (Containers, Workers Builds Configuration,
Account Custom Pages, Access: Custom Pages) is unused by this project. Harmless,
but you can drop it to keep the token minimal.

## Why each one

### Frontend (Cloudflare Pages)

```text
CLOUDFLARE_API_TOKEN  → Account · Cloudflare Pages: Edit
                        Account · Account Settings: Read (recommended)
                        Zone · DNS: Edit + Zone · Read (only if CI should attach
                                                          the custom domain)
CLOUDFLARE_ACCOUNT_ID
```

- `pages deploy` uploads files: **Pages: Edit**.
- Creating the project via API: **Pages: Edit**.
- Attaching `certora.shovan04.in`: **Pages: Edit** creates the Pages domain;
  **DNS: Edit** (zone) is what lets Cloudflare write the CNAME record. Without
  it the deploy still succeeds and the workflow warns — attach the domain once
  in the dashboard instead.

### Backend (Worker + D1 + R2)

```text
Workers Scripts: Edit        → wrangler deploy
Workers R2 Storage: Edit     → wrangler r2 bucket create / object ops
D1: Edit                     → wrangler d1 create
                               wrangler d1 migrations apply --remote
Zone · Workers Routes: Edit  → route certora.shovan04.in/api/* to the Worker
```

The Worker bindings (`DB`, `FILES`) in `backend/wrangler.jsonc` need no extra
permission at **runtime**; the permissions above are for **deploying** and for
remote migrations.

### Not needed

| Permission | Why not |
| --- | --- |
| Queues: Edit | The queue is Upstash Redis over HTTPS, not Cloudflare Queues. |
| Workers KV: Edit | No KV namespace is used. |
| Containers | No containers involved. |
| Workers Builds Configuration | We build in GitHub Actions, not Workers Builds. |
| Account Custom Pages / Access: Custom Pages | Those are Zero Trust custom pages. |
| SSL/TLS / Certificates | Pages and Workers provision certificates automatically. |

## Optional (debugging only)

| Permission | Use |
| --- | --- |
| Workers Tail: Read | `wrangler tail` live logs for the backend Worker |
| Account Analytics: Read | Dashboard/analytics API reads |

## Creating the token

Cloudflare dashboard → **My Profile → API Tokens → Create Token → Custom token**:

1. **Permissions**
   - Account · Cloudflare Pages · **Edit**
   - Account · Workers Scripts · **Edit**
   - Account · Workers R2 Storage · **Edit**
   - Account · D1 · **Edit**
   - Account · Account Settings · **Read**
   - Zone · DNS · **Edit**
   - Zone · Workers Routes · **Edit**
   - Zone · Zone · **Read**
2. **Account resources** → include `Shovan's Personal account`
3. **Zone resources** → include `shovan04.in` only
4. **TTL** → set an expiry, rotate periodically

Then add to GitHub → **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN` — the token above
- `CLOUDFLARE_ACCOUNT_ID` — account ID from the dashboard

## Verifying the token

```bash
curl -sS https://api.cloudflare.com/client/v4/user/tokens/verify \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" | jq '.result'

curl -sS "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" | jq '.success'
```
