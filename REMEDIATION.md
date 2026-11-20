# Repository Remediation — Status Report

Branch: `audit/fixes`  
Target: https://github.com/rachts/vitamend-org  
Date: 2026-11-20  

---

## Phase 0: Gates, Core Security, and Stability

| Finding ID | Focus / Title | Status | Commit SHA | Tests Added | Details / Verification |
|---|---|---|---|---|---|
| **M-00** | Install minimal CI gate | **DONE** | `79f6810` | 0 | Added `.github/workflows/ci.yml` running lint, typecheck, and vitest on push/PR for `main` and `audit/fixes`. |
| **M-01** | Lockfile & engine consistency | **DONE** | `eac6a06` | 0 | Regenerated lockfile with `preact-render-to-string@6.8.3` resolving npm 10 `npm ci` break; pinned `packageManager: npm@10.9.2`, engine constraints `>=10 <12`, and Dockerfile npm installation. |
| **M-02** | Object-level & role authorization on list endpoints | **DONE** | `b43282f` | +11 (`tests/authz-matrix.test.ts`) | Added authenticated `GET` handler to `/api/volunteers` restricting access to `admin` and `volunteer`; enabled `volunteer` role in `/api/inventory` GET alongside `admin`; verified `/api/events` is strictly public non-PII. |
| **M-03** | Spoof-resistant client IP extraction | **DONE** | `e7b2ddb` | +1 (`tests/rate-limit-security.test.ts`) | Platform-gated `getClientIp` behind `VERCEL === "1"` or `TRUST_PROXY_HOPS`; untrusted requests fall back to direct remote IP / connection address; documented docker-compose proxy hops. |
| **M-04** | HTML escaping in notification emails | **DONE** | `ab816c4` | +1 (`tests/notifications-security.test.ts`) | Added `escapeHtml` utility and applied it across all user-supplied variables in HTML email templates in `lib/notifications.ts` preventing HTML/script injection. |
| **M-05** | Push expiry predicate to MongoDB & handle missing expiry | **DONE** | `c93deda` | +2 (`tests/inventory-filter.test.ts`) | Pushed `minExpiry` date filtering directly into Mongo query in `app/api/inventory/route.ts`; added fallback for null/invalid dates setting `daysUntilExpiry: null` with warning logs. |
| **M-06** | Preserve console.error / console.warn in production | **DONE** | `d08882d` | +1 (`tests/next-config.test.ts`) | Configured `removeConsole: { exclude: ["error", "warn"] }` in `next.config.mjs` to keep runtime error and warning observability; sanitized OCR log parameters. |
| **M-07** | Account enumeration, registration roles & user provisioning | **DONE** | `fb2e77e` | +1 (`tests/auth-routes-security.test.ts`) | Byte-identical generic 201 response for existing users; non-mutating existing-user notification email; restricted public registration to `donor` and `recipient` (rejecting `admin`, `volunteer`, `ngo` with 400); created `scripts/provision-user.ts` and `scripts/audit-ngo-users.ts`. |
| **M-08** | Public stats rate limiting & revalidation caching | **DONE** | `5a4f72c` | +1 (`tests/public-stats.test.ts`) | Added 60/min IP-based rate limiting to `/api/stats`; added `export const revalidate = 60`; exempted `/api/stats` from blanket Next.js headers `no-store` to allow caching. |
| **M-09** | Static import for AI verification engine | **DONE** | `86e7017` | 0 | Converted dynamic `await import("@/lib/ai-verification-engine")` to top-level static import in `app/api/donations/route.ts`, eliminating lazy-loading latency spikes on donation submissions. |
| **M-10** | Safe script write guards, dry-run default & random admin password | **DONE** | `fb07efc` | +3 (`tests/script-guards.test.ts`) | Created `assertSafeWriteTarget` refusing non-localhost / Atlas SRV URIs without `--yes-i-mean-prod` or `ALLOW_NON_LOCAL_WRITES=1`; mandated `--apply` for database mutations in `scripts/seed-demo.ts`; randomized demo admin passwords using `crypto.randomBytes(16)`. |

---

## Test Suite Evolution

- **Pre-Flight Baseline:** 27 test files, 177 tests (all passing)
- **Phase 0 Completed:** 32 test files, 198 tests (all passing)
- **Net Delta:** +5 test files, +21 tests, 0 regressions
- **Quality Gates:** `npm run type-check` (0 errors), `npm run lint` (0 warnings), `npm test` (198/198 passed)
