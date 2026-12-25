import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ eval: vi.fn(), construct: vi.fn() }));
vi.mock("@upstash/redis", () => ({
  Redis: class {
    eval = mocks.eval;
    constructor(...args: unknown[]) { mocks.construct(...args); }
  },
}));

describe("fixed-window rate limiting", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(120_000);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
  const request = (path = "/api/auth/register") => new Request(`https://vitamend.in${path}`, { headers: { "x-forwarded-for": "203.0.113.1" } });

  it("does not construct Redis at import and denies unconfigured production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { checkRateLimit } = await import("@/lib/rate-limit");
    expect(mocks.construct).not.toHaveBeenCalled();
    expect(await checkRateLimit(request())).toMatchObject({ allowed: false, remaining: 0, reset: 180_000 });
  });

  it("counts the local development quota and resets at the fixed boundary", async () => {
    const { checkRateLimit } = await import("@/lib/rate-limit");
    expect(await checkRateLimit(request(), 2)).toMatchObject({ allowed: true, remaining: 1, reset: 180_000 });
    vi.setSystemTime(179_000);
    expect(await checkRateLimit(request(), 2)).toMatchObject({ allowed: true, remaining: 0, reset: 180_000 });
    expect((await checkRateLimit(request(), 2)).allowed).toBe(false);
    vi.setSystemTime(180_000);
    expect(await checkRateLimit(request(), 2)).toMatchObject({ allowed: true, remaining: 1, reset: 240_000 });
  });

  it("preserves direct and factory call forms without promising refill", async () => {
    const { rateLimit } = await import("@/lib/rate-limit");
    expect((await rateLimit(request(), 2, 999)).remaining).toBe(1);
    expect((await rateLimit(2, 1)(request())).remaining).toBe(0);
    expect((await rateLimit(2, 999)(request())).allowed).toBe(false);
    expect((await rateLimit(request("/api/test-path"), 2)).remaining).toBe(1);
    expect((await rateLimit(request())).remaining).toBe(99);
  });

  it("uses an atomic first-hit expiry and stable window keys", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    mocks.eval.mockResolvedValue(1);
    const { checkRateLimit } = await import("@/lib/rate-limit");
    await checkRateLimit(request(), 5);
    vi.setSystemTime(150_000);
    expect((await checkRateLimit(request(), 5)).reset).toBe(180_000);
    expect(mocks.construct).toHaveBeenCalledTimes(1);
    expect(mocks.eval.mock.calls[0][0]).toContain("if count == 1 then");
    expect(mocks.eval.mock.calls[0][1]).toEqual(mocks.eval.mock.calls[1][1]);
    expect(mocks.eval.mock.calls[0][2]).toEqual([60]);
    expect(mocks.eval.mock.calls[1][2]).toEqual([30]);
  });

  it("accepts positive integer numbers and numeric strings from Redis eval", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    const { checkRateLimit, checkQuotaRateLimit } = await import("@/lib/rate-limit");

    mocks.eval.mockResolvedValueOnce(1);
    expect(await checkRateLimit(request(), 5)).toMatchObject({ allowed: true, remaining: 4 });
    mocks.eval.mockResolvedValueOnce("1");
    expect(await checkRateLimit(request(), 5)).toMatchObject({ allowed: true, remaining: 4 });
    mocks.eval.mockResolvedValueOnce(" 3 ");
    expect(await checkRateLimit(request(), 5)).toMatchObject({ allowed: true, remaining: 2 });
    mocks.eval.mockResolvedValueOnce("6");
    expect(await checkRateLimit(request(), 5)).toMatchObject({ allowed: false, remaining: 0 });

    mocks.eval.mockResolvedValueOnce(2);
    expect(await checkQuotaRateLimit("ocr:global:2026-12-25", 5, 86400)).toMatchObject({ allowed: true, remaining: 3 });
    mocks.eval.mockResolvedValueOnce("4");
    expect(await checkQuotaRateLimit("ocr:global:2026-12-25", 5, 86400)).toMatchObject({ allowed: true, remaining: 1 });
    mocks.eval.mockResolvedValueOnce(" 6 ");
    expect(await checkQuotaRateLimit("ocr:global:2026-12-25", 5, 86400)).toMatchObject({ allowed: false, remaining: 0 });
  });

  it("fails closed on configured Redis outages and malformed responses without logging secrets", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const secretUrl = "https://redis.example";
    const secretToken = "super-secret-upstash-token";
    vi.stubEnv("UPSTASH_REDIS_REST_URL", secretUrl);
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", secretToken);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { checkRateLimit, checkQuotaRateLimit } = await import("@/lib/rate-limit");

      const upstashErr = new Error(`NOPERM denied for ${secretToken} at ${secretUrl}, command was: ["eval","script","1","secret-key"]`);
      upstashErr.name = "UpstashError";
      mocks.eval.mockRejectedValueOnce(upstashErr);
      expect((await checkRateLimit(request())).allowed).toBe(false);
      expect(errorSpy).toHaveBeenLastCalledWith("[rate-limit] fail-closed", {
        reason: "redis_error",
        name: "UpstashError",
        code: undefined,
        upstashError: "NOPERM denied for [REDACTED] at [REDACTED_URL]",
      });

      const invalidValues = [
        null, undefined, "", "   ", "0", "-1", "1.5", "abc", "1e2", "0x1",
        "9007199254740993", true, false, [1], {}, NaN, Infinity, -1, 0, 1.5,
      ];
      for (const value of invalidValues) {
        mocks.eval.mockResolvedValueOnce(value);
        expect((await checkRateLimit(request())).allowed).toBe(false);
        expect(errorSpy).toHaveBeenLastCalledWith("[rate-limit] fail-closed", {
          reason: "bad_response",
          resultType: typeof value,
        });
      }

      mocks.eval.mockResolvedValueOnce(6);
      expect((await checkRateLimit(request(), 5)).allowed).toBe(false);

      mocks.eval.mockRejectedValueOnce(new Error("unavailable"));
      expect((await checkQuotaRateLimit("ocr:anon:203.0.113.1:100", 5, 3600)).allowed).toBe(false);
      expect(errorSpy).toHaveBeenLastCalledWith("[rate-limit] fail-closed", {
        reason: "redis_error",
        name: "Error",
        code: undefined,
      });

      for (const value of [null, "", "0", "-1", "1.5", "abc", true, [1], {}, NaN]) {
        mocks.eval.mockResolvedValueOnce(value);
        expect((await checkQuotaRateLimit("ocr:anon:203.0.113.1:100", 5, 3600)).allowed).toBe(false);
      }

      const serializedLogs = JSON.stringify(errorSpy.mock.calls);
      expect(serializedLogs).not.toContain(secretToken);
      expect(serializedLogs).not.toContain(secretUrl);
      expect(serializedLogs).not.toContain("secret-key");
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("logs missing_env without secrets when unconfigured in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { checkRateLimit, checkQuotaRateLimit } = await import("@/lib/rate-limit");
      expect((await checkRateLimit(request())).allowed).toBe(false);
      expect(errorSpy).toHaveBeenLastCalledWith("[rate-limit] fail-closed", { reason: "missing_env" });
      expect((await checkQuotaRateLimit("ocr:global:2026-12-25", 500, 86400)).allowed).toBe(false);
      expect(errorSpy).toHaveBeenLastCalledWith("[rate-limit] fail-closed", { reason: "missing_env" });
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("prevents rate-limit bypass via x-forwarded-for header rotation", async () => {
    const { checkRateLimit } = await import("@/lib/rate-limit");
    // Client attempts 6 requests rotating the leftmost (spoofed) IP in x-forwarded-for,
    // but the upstream proxy appends the real remote address as the last entry.
    for (let i = 1; i <= 5; i++) {
      const req = new Request("https://vitamend.in/api/auth/register", {
        headers: { "x-forwarded-for": `198.51.100.${i}, 203.0.113.50` },
      });
      const result = await checkRateLimit(req, 5);
      expect(result.allowed).toBe(true);
    }
    const sixthReq = new Request("https://vitamend.in/api/auth/register", {
      headers: { "x-forwarded-for": "198.51.100.99, 203.0.113.50" },
    });
    const sixthResult = await checkRateLimit(sixthReq, 5);
    expect(sixthResult.allowed).toBe(false);
  });

  it("prioritizes x-vercel-forwarded-for when VERCEL=1 is set", async () => {
    vi.stubEnv("VERCEL", "1");
    const { checkRateLimit, getClientIp } = await import("@/lib/rate-limit");
    const req = new Request("https://vitamend.in/api/auth/register", {
      headers: {
        "x-vercel-forwarded-for": "192.0.2.1, 10.0.0.1",
        "x-real-ip": "198.51.100.1",
        "x-forwarded-for": "203.0.113.199, 203.0.113.200",
      },
    });
    expect(getClientIp(req)).toBe("192.0.2.1");
    // 6 attempts with rotating x-forwarded-for but constant x-vercel-forwarded-for
    for (let i = 1; i <= 5; i++) {
      const attempt = new Request("https://vitamend.in/api/auth/register", {
        headers: {
          "x-vercel-forwarded-for": "192.0.2.1",
          "x-forwarded-for": `10.0.0.${i}`,
        },
      });
      expect((await checkRateLimit(attempt, 5)).allowed).toBe(true);
    }
    const sixth = new Request("https://vitamend.in/api/auth/register", {
      headers: {
        "x-vercel-forwarded-for": "192.0.2.1",
        "x-forwarded-for": "10.0.0.99",
      },
    });
    expect((await checkRateLimit(sixth, 5)).allowed).toBe(false);
  });

  it("buckets to unknown when VERCEL is unset and TRUST_PROXY_HOPS is 0, limiting rotated xff", async () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("TRUST_PROXY_HOPS", "0");
    const { checkRateLimit, getClientIp } = await import("@/lib/rate-limit");
    const sampleReq = new Request("https://vitamend.in/api/auth/signin", {
      headers: { "x-forwarded-for": "203.0.113.1" },
    });
    expect(getClientIp(sampleReq)).toBe("unknown");

    // Rotate X-Forwarded-For: since TRUST_PROXY_HOPS=0, all bucket to "unknown"
    for (let i = 1; i <= 5; i++) {
      const attempt = new Request("https://vitamend.in/api/auth/signin", {
        headers: { "x-forwarded-for": `198.51.100.${i}` },
      });
      expect((await checkRateLimit(attempt, 5)).allowed).toBe(true);
    }
    const sixth = new Request("https://vitamend.in/api/auth/signin", {
      headers: { "x-forwarded-for": "198.51.100.99" },
    });
    expect((await checkRateLimit(sixth, 5)).allowed).toBe(false);
  });

  it("extracts trusted hop from x-forwarded-for based on TRUST_PROXY_HOPS", async () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("TRUST_PROXY_HOPS", "1");
    const { getClientIp } = await import("@/lib/rate-limit");
    const req = new Request("https://vitamend.in/api/auth/register", {
      headers: { "x-forwarded-for": "198.51.100.1, 198.51.100.2, 203.0.113.77" },
    });
    expect(getClientIp(req)).toBe("203.0.113.77");

    const singleReq = new Request("https://vitamend.in/api/auth/register", {
      headers: { "x-forwarded-for": "203.0.113.88" },
    });
    expect(getClientIp(singleReq)).toBe("203.0.113.88");

    // 2 hops
    vi.stubEnv("TRUST_PROXY_HOPS", "2");
    const twoHops = await import("@/lib/rate-limit");
    expect(twoHops.getClientIp(req)).toBe("198.51.100.2");

    const unknownReq = new Request("https://vitamend.in/api/auth/register");
    expect(getClientIp(unknownReq)).toBe("unknown");
  });
});
