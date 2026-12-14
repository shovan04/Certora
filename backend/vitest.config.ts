import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      // Tests must not reach the developer's real Upstash database (or depend
      // on queue/cron timing): blank the credentials so the in-memory limiter
      // and inline job processing are exercised deterministically.
      miniflare: {
        bindings: {
          // Tests exercise production rules (queue guard) without real Redis.
          ENVIRONMENT: "production",
          UPSTASH_REDIS_REST_URL: "",
          UPSTASH_REDIS_REST_TOKEN: "",
        },
      },
    }),
  ],
  test: {
    include: ["test/**/*.test.ts"],
  },
});