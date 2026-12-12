import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

interface HealthEnvelope {
  success: boolean;
  data: {
    status: string;
    version: string;
    checks: { database: string; redis: string };
  };
}

describe("GET /api/health", () => {
  it("reports the service and its dependencies", async () => {
    const response = await SELF.fetch("https://certora.test/api/health");
    expect(response.status).toBe(200);

    const body = (await response.json()) as HealthEnvelope;
    expect(body.success).toBe(true);
    expect(body.data.status).toBe("ok");
    expect(body.data.version).toBe("0.1.0");
    expect(body.data.checks.database).toBe("up");
    expect(body.data.checks.redis).toBe("skipped");
  });

  it("returns a JSON envelope for unknown routes", async () => {
    const response = await SELF.fetch("https://certora.test/api/does-not-exist");
    expect(response.status).toBe(404);

    const body = (await response.json()) as { success: boolean; error: { code: string } };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("NOT_FOUND");
  });
});
