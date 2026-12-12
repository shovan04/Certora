# bin/

Operator scripts that run on Node (never bundled into the Worker or shipped in
the client). Keep them dependency-free where possible.

| Script | Purpose |
| --- | --- |
| `generate-secret.mjs` | Print a 32-byte base64url secret for `SESSION_SECRET` |
