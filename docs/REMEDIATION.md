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

## Phase 1: Structural Security, Authorization, and Data Lifecycle

### Gate Verification: P-10 (Notifications Leak)
- **A-01:** History check confirmed the route never contained unscoped `Notification.find({})`. In both commits (`91c098a` and `0dff982`), the query was strictly scoped to `{ userId: session.user.id, read: false }`.
- **A-02:** Verbatim query: `const notifications = await Notification.find({ userId: session.user.id, read: false }).sort({ createdAt: -1 }).limit(20).lean();`
- **A-03:** No intervening leak or fix between `6d31769` and `770e9f1`.
- **A-04:** Verified by `tests/authz-matrix.test.ts` asserting queries are scoped per authenticated user session.
- **Verdict:** `NOT REPRODUCED` (prior review was a false positive).

### Phase 0 Verification Gaps Closed (`364f8f4`)
- **B-01 (M-06 Log Sanitization):** Sanitized `/api/ocr` request log to print only `file.size` and `sha256` buffer hash, eliminating client-controlled filenames and MIME types from server logs. Added test in `tests/ocr-api.test.ts`.
- **B-02 (M-08 Cache Header Verification):** Executed `curl -sI` against `/api/stats`; verified `Cache-Control: public, s-maxage=60, stale-while-revalidate=120`.
- **B-03 (M-09 Bundle Impact):** Confirmed 0 client JS bundle impact (server-side Node.js route).
- **B-04 (M-07 Provisioning Guard):** Audited database with `scripts/audit-ngo-users.ts` (0 NGO accounts found); fortified `scripts/provision-user.ts` with `assertSafeWriteTarget` guard and documented operator access.
- **B-05 (M-07 Role Validation):** Verified public registration endpoint rejects `ngo`, `admin`, and `volunteer` roles with HTTP 400.

### Phase 1 Remediation Log

| Finding ID | Focus / Title | Status | Commit SHA | Tests Added | Details / Verification |
|---|---|---|---|---|---|
| **M-11** | OCR quota tiers, dedicated Gemini key & access gating | **DONE** | `7525d54` | +5 (`tests/ocr-quota.test.ts`) | Added `checkQuotaRateLimit` in `lib/rate-limit.ts`; supported dedicated `GEMINI_OCR_API_KEY` fallback in `lib/ai/gemini-ocr.ts`; enforced global daily limit (500/day -> 503), authenticated user limit (20/day per sha256(email)), and restricted unauthenticated scans to `/test-ocr` and `/demo` (5/hr per IP); unauthorized requests return 401. |
| **M-12** | Anonymize donor PII, scrub locations & add noindex | **DONE** | `2d95d5e` | +7 (`tests/transparency-anonymization.test.ts`) | Implemented `formatTransparencyRecord` in `lib/transparency.ts`; defaulted anonymous callers to `"Anonymous Donor"` and scrubbed street addresses to `null`; preserved full donor/location data only for document owners and admins; added `noindex, nofollow` metadata to `/transparency/[id]`; created `/api/transparency/[id]/route.ts`. |
| **M-13** | Delete unused /api/upload route & audit blob storage | **DONE** | `aa07541` | 0 | Removed dead `/api/upload` endpoint; audited Vercel Blob store confirming 0 dangling uploads; removed obsolete test references. |
| **M-14** | Live tokenVersion revalidation, session revocation & 8h admin cap | **DONE** | `7235645` | +4 (`tests/session-revocation.test.ts`) | Added `tokenVersion` to `models/User.ts`; bumped `tokenVersion` on password reset and role changes; created `requireRole` in `lib/authz.ts` verifying live database tokenVersion on sensitive admin/volunteer routes; capped admin/volunteer JWT session duration to 8 hours in `auth.config.ts`. |
| **M-15** | Configure HSTS & staged Content Security Policy (Report-Only) | **DONE** | `2ff4a5d` | +1 (`tests/next-config.test.ts`) | Added `Strict-Transport-Security: max-age=31536000; includeSubDomains` (without `preload`); added staged `Content-Security-Policy-Report-Only` header in `next.config.mjs`; maintained strict `X-Frame-Options: DENY`. |
| **M-16a** | Image evidence retention, evidenceExpiresAt & cron purge | **DONE** | `7633e20` | +3 (`tests/evidence-retention.test.ts`) | Added indexed `evidenceExpiresAt` field to `models/Medicine.ts` (90-day retention); populated expiration upon donation intake and admin review; created `/api/cron/purge-evidence` gated by `CRON_SECRET`; registered daily cron (`0 3 * * *`) in `vercel.json`. |
| **M-16b** | Soft account deletion, donor record anonymization & privacy disclosure | **DONE** | `d8dd60a` | +4 (`tests/account-deletion.test.ts`, `tests/auth-routes-security.test.ts`) | Added `deletedAt` to `models/User.ts`; blocked login for soft-deleted accounts in `lib/auth.ts` with timing-equalizing dummy bcrypt; implemented authenticated `POST /api/account/delete` to anonymize donation records (`donorName: "Deleted"`) while preserving `donorId` for statutory audit, scrub PII, randomize password, and bump `tokenVersion`; updated `privacy-policy/page.tsx` with 90-day retention disclosures and legal review TODO. |

### Operational & Environment Configurations
1. **Google Cloud Budget Alert (`GEMINI_OCR_API_KEY`):** Operators must configure a budget alert in Google Cloud Console on the Gemini API project (recommended threshold: 80% of monthly budget cap) to safeguard against billing spikes alongside the application-level 500 scans/day global ceiling.
2. **Vercel Cron Secret:** Operators must configure `CRON_SECRET` in Vercel environment variables to authenticate the daily automated evidence purge trigger (`/api/cron/purge-evidence`).
3. **Statutory Retention Compliance:** In accordance with pharmaceutical audit standards and the Indian DPDP Act 2023, user accounts are soft-deleted with personal data scrubbed, while medicine distribution manifests retain anonymized linkage (`donorId`) for product recall and safety traceability.

---

## Test Suite Evolution

- **Pre-Flight Baseline:** 27 test files, 177 tests (all passing)
- **Phase 0 Completed:** 32 test files, 198 tests (all passing)
- **Phase 1 Completed:** 37 test files, 223 tests (all passing)
- **Net Delta across Phase 0 & Phase 1:** +10 test files, +46 tests, 0 regressions
- **Quality Gates:** `npm run type-check` (0 errors), `npm run lint` (0 warnings), `npm test` (223/223 passed)
