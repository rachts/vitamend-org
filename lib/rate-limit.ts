import { Redis } from "@upstash/redis";

let redis: Redis | undefined;
const localWindows = new Map<string, { count: number; reset: number }>();
const WINDOW_MS = 60_000;
const incrementWindow = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
  return count
`;

function parseRedisCount(result: unknown): number | null {
  if (typeof result !== "number" && (typeof result !== "string" || !/^\d+$/.test(result.trim()))) {
    return null;
  }
  const count = Number(result);
  return Number.isSafeInteger(count) && count >= 1 ? count : null;
}

function logRateLimitFailure(
  reason: "missing_env" | "bad_response" | "redis_error",
  meta?: { err?: unknown; resultType?: string }
) {
  if (reason === "bad_response") {
    console.error("[rate-limit] fail-closed", { reason, resultType: meta?.resultType });
    return;
  }
  const err = meta?.err;
  const cause =
    err && typeof err === "object" && "cause" in err
      ? (err as { cause?: { code?: unknown } }).cause
      : undefined;
  let upstashError: string | undefined;
  if (err instanceof Error && err.name === "UpstashError") {
    let sanitized = err.message.split(", command was:")[0] ?? "";
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (token) sanitized = sanitized.replaceAll(token, "[REDACTED]");
    if (url) sanitized = sanitized.replaceAll(url, "[REDACTED_URL]");
    upstashError = sanitized.slice(0, 120);
  }
  const detail =
    err instanceof Error
      ? {
          name: err.name,
          code: typeof cause?.code === "string" ? cause.code : undefined,
          ...(upstashError ? { upstashError } : {}),
        }
      : undefined;
  console.error("[rate-limit] fail-closed", { reason, ...(detail ?? {}) });
}

export interface RateLimitResult {
  success: boolean;
  allowed: boolean;
  remaining: number;
  reset: number;
}

export function getClientIp(req: Request): string {
  if (process.env.VERCEL === "1") {
    return req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  }
  const hops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  const xff = req.headers.get("x-forwarded-for");
  if (hops > 0 && xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    return parts[Math.max(0, parts.length - hops)] ?? "unknown";
  }
  return "unknown";
}

export async function checkQuotaRateLimit(
  key: string,
  capacity: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const reset = now + windowSeconds * 1000;
  const denied = { success: false, allowed: false, remaining: 0, reset };
  if (!Number.isSafeInteger(capacity) || capacity < 1) return denied;

  const configured = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN;
  let count: number;
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      logRateLimitFailure("missing_env");
      return denied;
    }
    for (const [entryKey, entry] of localWindows) {
      if (entry.reset <= now) localWindows.delete(entryKey);
    }
    count = (localWindows.get(key)?.count ?? 0) + 1;
    localWindows.set(key, { count, reset });
  } else {
    try {
      redis ??= new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL!,
        token: process.env.UPSTASH_REDIS_REST_TOKEN!,
      });
      const result = await redis.eval(incrementWindow, [key], [windowSeconds]);
      const parsed = parseRedisCount(result);
      if (parsed === null) {
        logRateLimitFailure("bad_response", { resultType: typeof result });
        return denied;
      }
      count = parsed;
    } catch (err) {
      logRateLimitFailure("redis_error", { err });
      return denied;
    }
  }
  const allowed = count <= capacity;
  return { success: allowed, allowed, remaining: Math.max(0, capacity - count), reset };
}

// A fixed one-minute window. The legacy third argument is accepted but ignored;
// it has never implemented token-bucket refill semantics.
export async function checkRateLimit(req: Request, capacity = 100, _legacyRefillRate?: number): Promise<RateLimitResult> {
  const now = Date.now();
  const reset = (Math.floor(now / WINDOW_MS) + 1) * WINDOW_MS;
  const denied = { success: false, allowed: false, remaining: 0, reset };
  if (!Number.isSafeInteger(capacity) || capacity < 1) return denied;
  const ip = getClientIp(req);
  // Isolate endpoints and limits so a permissive endpoint cannot consume or
  // bypass the stricter authentication quota.
  const key = `rate-limit:${new URL(req.url).pathname}:${capacity}:${ip}:${Math.floor(now / WINDOW_MS)}`;
  const configured = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN;
  let count: number;
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      logRateLimitFailure("missing_env");
      return denied;
    }
    for (const [entryKey, entry] of localWindows) {
      if (entry.reset <= now) localWindows.delete(entryKey);
    }
    count = (localWindows.get(key)?.count ?? 0) + 1;
    localWindows.set(key, { count, reset });
  } else {
    try {
      redis ??= new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL!,
        token: process.env.UPSTASH_REDIS_REST_TOKEN!,
      });
      const result = await redis.eval(incrementWindow, [key], [Math.ceil((reset - now) / 1000)]);
      const parsed = parseRedisCount(result);
      if (parsed === null) {
        logRateLimitFailure("bad_response", { resultType: typeof result });
        return denied;
      }
      count = parsed;
    } catch (err) {
      // Configured storage failure is never permission to bypass the limit.
      logRateLimitFailure("redis_error", { err });
      return denied;
    }
  }
  const allowed = count <= capacity;
  return { success: allowed, allowed, remaining: Math.max(0, capacity - count), reset };
}

export function rateLimit(req: Request): Promise<RateLimitResult>;
export function rateLimit(req: Request, capacity?: number, legacyRefillRate?: number): Promise<RateLimitResult>;
export function rateLimit(capacity?: number, legacyRefillRate?: number): (req: Request) => Promise<RateLimitResult>;
export function rateLimit(reqOrCapacity?: Request | number, capacity = 100, _legacyRefillRate?: number) {
  if (reqOrCapacity && typeof reqOrCapacity === "object" && "headers" in reqOrCapacity) {
    return checkRateLimit(reqOrCapacity, capacity);
  }
  const limit = typeof reqOrCapacity === "number" ? reqOrCapacity : 10;
  return (req: Request) => checkRateLimit(req, limit);
}
