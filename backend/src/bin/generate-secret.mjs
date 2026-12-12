#!/usr/bin/env node
// Generates a 32-byte secret for SESSION_SECRET / local auth testing.
// Usage: node backend/src/bin/generate-secret.mjs
import { randomBytes } from "node:crypto";

console.log(randomBytes(32).toString("base64url"));
