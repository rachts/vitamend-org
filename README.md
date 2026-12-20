<div align="center">

<h1>VitaMend</h1>

<p><strong>Prototype AI-assisted pharmaceutical redistribution platform bridging sealed, unexpired surplus medicine to verified charitable dispensaries and NGO partners serving patients below the poverty line across India.</strong></p>

<p>
  <a href="https://vitamend-ngo.vercel.app/"><strong>Live Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="#screenshots"><strong>Screenshots</strong></a>
  &nbsp;·&nbsp;
  <a href="#how-it-works"><strong>How It Works</strong></a>
  &nbsp;·&nbsp;
  <a href="#getting-started"><strong>Local Setup</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/rachts/vitamend-org/issues"><strong>Issues</strong></a>
</p>

<p>
  <a href="https://github.com/rachts/vitamend-org/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/rachts/vitamend-org/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" /></a>
  <img src="https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tests-247%2F247%20passing-2C3320?style=flat-square" alt="Vitest 247/247 passing" />
  <img src="https://img.shields.io/github/license/rachts/vitamend-org?style=flat-square" alt="MIT License" />
</p>

</div>

---

## Why VitaMend Exists

Normal retail medicine prices at MRP are often too high for households below the poverty line—forcing families to delay treatment, skip doses, or buy partial strips—even while sealed, unexpired medicines go unused in cities. Households bore **42.7% of total health expenditure out of pocket in 2023–24** (National Health Accounts).

While affordable generic programmes such as **Pradhan Mantri Bhartiya Janaushadhi Kendras** (**20,149 kendras** stocking **2,110 medicines** and **315 surgicals** at **50–80% below branded MRP** as of 30 June 2026, PIB/Parliament) and free government clinics come first, stock availability and awareness gaps remain. India currently lacks an organised nationwide household re-donation system with batch/expiry screening and audited partner handoff (CDSCO's May 2025 guidance addresses retail disposal take-back rather than household redistribution).

VitaMend prototypes a gated, pharmacist-reviewed software bridge to help route verified sealed surplus to charitable dispensaries and NGO partners serving poor patients free.

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/home-hero.png" alt="VitaMend homepage hero featuring medicine eligibility quick check and live operational counters" width="100%" />
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/ocr-workbench.png" alt="VitaMend Scan Desk AI OCR workbench for uploading packaging photos and reviewing extracted fields" width="100%" />
      <p align="center"><strong>AI Label Scan Workbench (<code>/test-ocr</code>)</strong><br /><sub>Gemini Vision extracts visible fields into an editable draft—never auto-accepted without review.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/safety-workflow.png" alt="VitaMend 4-step safety verification workflow on the About page" width="100%" />
      <p align="center"><strong>4-Step Verification Architecture (<code>/about</code>)</strong><br /><sub>Label scan, advisory safety screening, pharmacist sign-off, and dispensary dispatch.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/donor-guide.png" alt="VitaMend Donor Guidelines showing accepted medicines and strictly prohibited items" width="100%" />
      <p align="center"><strong>Donor Eligibility &amp; Safety Rules (<code>/donor-guide</code>)</strong><br /><sub>Clear intake boundary enforcing factory-sealed packaging and the 60-day shelf-life floor.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/medicine-store.png" alt="VitaMend public catalog of pharmacist-verified available surplus medicines" width="100%" />
      <p align="center"><strong>Verified Essential Medicines Catalog (<code>/store</code>)</strong><br /><sub>Approved surplus sorted by nearest expiry for charitable dispensary and NGO allocation.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/dispensary-portal.png" alt="VitaMend Dispensary and NGO Partner Portal showing shortage queue and registration" width="100%" />
      <p align="center"><strong>Dispensary &amp; NGO Partner Portal (<code>/clinics</code>)</strong><br /><sub>Charitable dispensaries and NGO partners submit urgent shortages and register credentials.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/transparency-dashboard.png" alt="VitaMend Real-Time Public Transparency Dashboard sourced from MongoDB" width="100%" />
      <p align="center"><strong>Public Transparency Dashboard (<code>/transparency</code>)</strong><br /><sub>Live database totals with untracked outcomes honestly marked <em>Unavailable</em>.</sub></p>
    </td>
  </tr>
</table>

---

## How It Works

Every donation passes through **4 gated stages** before reaching a patient via a partner dispensary or NGO:

| Stage | Module / Route | What Happens | Gate Enforced |
|---|---|---|---|
| **1. Donor Submission & Intake Screening** | [`/donate`](app/(public)/donate/donation-form.tsx) · [`POST /api/donations`](app/api/donations/route.ts) | Authenticated donors upload up to 5 packaging photos (`<= 512 KB` each, JPEG/PNG/WebP magic-byte validated) and confirm batch/expiry details. | Zod schema enforces `>= 60` days remaining shelf life (`MIN_SHELF_LIFE_DAYS = 60`). |
| **2. AI OCR & Duplicate Cross-Check** | [`runVerificationPipeline`](lib/ai-verification-engine.ts) · [`POST /api/ocr`](app/api/ocr/route.ts) | Gemini Vision transcribes visible name, generic salt, dosage, batch, expiry, manufacturer, and MRP; checks visual tampering hints and 30-day duplicate batches using two-row rolling Levenshtein distance. | Advisory only: always sets status to `under_review`; never overwrites donor values or auto-approves. |
| **3. Mandatory Pharmacist Review** | [`/admin/review`](app/admin/review/page.tsx) · [`POST /api/admin/review`](app/api/admin/review/route.ts) | Admin/pharmacist reviewers inspect packaging evidence, correct extracted fields (logged to `AILearningDataset`), and approve or reject in an atomic MongoDB transaction. | Unexpired verification + live DB `tokenVersion` check (`requireRole("admin")`). |
| **4. Dispensary Allocation & Audit Trail** | [`/clinics`](app/(public)/clinics/page.tsx) · [`/api/distribution`](app/api/distribution/route.ts) | Verified stock enters `Inventory`, matches against partner dispensary/NGO requests, decrements atomically during dispatch, and records `Distribution` and `VerificationLog` entries. | Schedule H/H1 drugs require a valid prescription at partner dispensing. |

---

## Key Features

- **Gemini Vision OCR Workbench (`/test-ocr`, `/demo`)**: Extracts structured medicine label fields (`rawText`, brand, composition, strength, batch, expiry, MRP, pack size) with client-side editing so donors verify every value before submission.
- **Tiered Rate Limiting & OCR Quotas**: Backed by Upstash Redis (`lib/rate-limit.ts`) with platform-gated client IP extraction, a `500/day` global OCR cap (configurable via `OCR_DAILY_CAP`), `20/day` per authenticated user (`sha256(email)`), and `5/hr` per IP on public `/test-ocr` and `/demo` pages.
- **Role-Based Access Control & Session Revocation**: Auth.js v5 JWT sessions (`donor`, `recipient`, `volunteer`, `admin`), public registration restricted to `donor` and `recipient`, 8-hour session cap for `admin`/`volunteer` roles, and live `tokenVersion` database verification via `requireRole()`.
- **Privacy, Anonymization & 90-Day Evidence Auto-Purge**:
  - Public transparency records (`lib/transparency.ts`) anonymize donor PII and strip street addresses for unauthenticated callers, with `noindex, nofollow` on `/transparency/[id]`.
  - Packaging image evidence (`packagingEvidence`) is scheduled for 90-day retention (`evidenceExpiresAt`) and purged daily by Vercel Cron (`0 3 * * *` via `/api/cron/purge-evidence`).
  - Soft account deletion (`POST /api/account/delete`) scrubs personal fields while retaining anonymized audit linkage (`donorId`) for pharmaceutical recall traceability.
- **Security Headers & CI**: HSTS (`max-age=31536000; includeSubDomains`), `X-Frame-Options: DENY`, staged `Content-Security-Policy-Report-Only`, Zod input validation across routes, and GitHub Actions CI.

---

## Safety, Compliance & Pilot Scope

> [!IMPORTANT]
> **Prototype / Pilot Notice:** VitaMend is an early-stage prototype with **no CDSCO approval or government certification**. It does not provide medical advice, sell pharmaceuticals, or replace Jan Aushadhi Kendras or public clinics. Any real-world deployment requires licensed pharmacist partners and alignment with State Drugs Control authorities.

- **60-Day Shelf-Life Gate**: Intake validation (`lib/donation-contract.ts`) requires at least 60 days remaining before expiration; label validation (`lib/validator.ts`) rejects expired items and flags items under 90 days for priority routing.
- **Human-in-the-Loop Pharmacist Sign-Off**: Automated OCR and tampering checks are strictly advisory; no donation enters inventory without human review.
- **Schedule H / H1 & Prohibited Items**: Schedule H/H1 prescription medicines are routed only to verified charitable dispensaries and NGO partners that require a valid prescription before dispensing. Schedule X / narcotics, loose tablets, opened bottles/syrups, cut strips, and cold-chain items without temperature logs are prohibited by intake policy and physical inspection.
- **Complementary to Jan Aushadhi & Safe Disposal**: Encourages Jan Aushadhi Kendras (`janaushadhi.gov.in`) and public clinics as primary care sources, and signposts expired or unsealed medicines to CDSCO May 2025 medicine take-back guidance and CPCB biomedical waste rules rather than household disposal.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 16 (`App Router`, Server Components, `standalone` output), React 19, TypeScript 5 (`strict`) |
| **Styling & UI** | Tailwind CSS 3, Lucide React, Radix UI Toast, `next-themes`, Three.js / `react-globe.gl` (`/live`) |
| **Database** | MongoDB Atlas via Mongoose 8 (transactional inventory & distribution updates) |
| **Authentication** | Auth.js v5 (`next-auth@5.0.0-beta.32`, Credentials + bcryptjs + JWT + `tokenVersion`) |
| **AI / OCR** | Google Generative AI SDK (`@google/generative-ai`, default `gemini-flash-lite-latest`, optional `GEMINI_OCR_API_KEY`) |
| **Rate Limiting & Cache** | Upstash Redis (`@upstash/redis`), Next.js ISR (`revalidate = 60` on `/api/stats`) |
| **Validation & Media** | Zod v4, Sharp |
| **Integrations** | Resend (transactional email notifications), Twilio webhook verification, Vercel Blob, Vercel Analytics & Speed Insights |
| **Testing & Tooling** | Vitest 4, Playwright, ESLint 9, GitHub Actions CI, Docker / Compose, Vercel (`bom1`) |

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20.0.0` and **npm** `10.x` (`>=10 <12`, `packageManager: npm@10.9.2`)
- **MongoDB** cluster or local instance
- **Google Gemini API key** (for live OCR; local dev also supports `MOCK_OCR_MODE=true` when `NODE_ENV !== "production"`)
- **Upstash Redis** REST URL & token (required in production; local development falls back to in-memory windows when unset)

### Local Installation

```sh
# 1. Clone the repository
git clone https://github.com/rachts/vitamend-org.git
cd vitamend-org

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env.local
# Edit .env.local with your MongoDB, NextAuth, Gemini, and optional Upstash/Resend keys

# 4. Start the development server
npm run dev
# → http://localhost:3000
```

### Docker

```sh
# Local stack with MongoDB via Docker Compose
docker compose up --build

# Or build the standalone Next.js container directly
docker build -t vitamend .
docker run --env-file .env.local -p 3000:3000 vitamend
```

### Environment Variables

See [`.env.example`](.env.example) for the starter template:

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string |
| `MONGODB_DB_NAME` | No | Database name (defaults to `vitamend`) |
| `MONGODB_URI_READ_ONLY` | No | Read-only URI used by inspection/audit scripts |
| `NEXTAUTH_URL` | Yes | Canonical app URL (`http://localhost:3000` locally) |
| `NEXTAUTH_SECRET` | Yes | Secret used to sign Auth.js JWT sessions |
| `GEMINI_API_KEY` | Yes* | Google Gemini API key (*unless `MOCK_OCR_MODE=true` in local non-prod dev) |
| `GEMINI_OCR_API_KEY` | No | Optional dedicated key for `/api/ocr` (falls back to `GEMINI_API_KEY`) |
| `GEMINI_MODEL` | No | Gemini model name (defaults to `gemini-flash-lite-latest`; pin exact version in prod) |
| `OCR_DAILY_CAP` | No | Global daily OCR limit (defaults to `500`) |
| `UPSTASH_REDIS_REST_URL` | Prod | Upstash Redis REST URL for rate limiting and OCR quotas |
| `UPSTASH_REDIS_REST_TOKEN` | Prod | Upstash Redis REST token |
| `CRON_SECRET` | Prod | Bearer secret authenticating `/api/cron/purge-evidence` |
| `RESEND_API_KEY` | No | Enables registration, password reset, and delivery emails |
| `TWILIO_AUTH_TOKEN` | No | Validates Twilio webhook signatures at `/api/webhooks/twilio` |
| `BLOB_READ_WRITE_TOKEN` | No | Vercel Blob storage token for hosted uploads |
| `NEXT_PUBLIC_APP_URL` | No | Public origin used by `robots.ts` and Twilio WhatsApp reply links |
| `TRUST_PROXY_HOPS` | No | Proxy hop count for `X-Forwarded-For` IP extraction outside Vercel |

---

## Verification & Testing

Run the full quality and build pipeline locally (matching CI and pre-deploy checks):

```sh
npm run type-check   # tsc --noEmit (0 errors)
npm run lint         # ESLint across app, components, lib, types, configs
npm test             # Vitest suite (42 test files, 247/247 tests passing)
npm run build        # Production Next.js build
```

Playwright end-to-end specs live in [`tests/e2e/donation-flow.spec.ts`](tests/e2e/donation-flow.spec.ts) (`npx playwright test`).

---

## Project Structure

```text
vitamend-org/
├── app/                     # Next.js App Router pages, layouts & API route handlers
│   ├── (public)/            # Landing, /donate, /store, /clinics, /transparency, /test-ocr, /donor-guide, /about, /contact, /legal/*
│   ├── (dashboard)/         # Authenticated user views (/dashboard, /inventory, /verification, /notifications, /profile, /settings)
│   ├── admin/               # Role-gated review queue, inventory, distributions & analytics
│   └── api/                 # Route handlers (ocr, donations, admin/review, distribution, stats, transparency, cron, webhooks)
├── components/              # Shared UI, NavBar, Footer, LiveDemo, TransparencyDashboard & 3D supply-chain views
├── docs/                    # Security remediation log (REMEDIATION.md) & README screenshots
├── lib/                     # Gemini OCR client, 4-stage verification engine, validators, RBAC, rate limiter, DB & notifications
├── models/                  # Mongoose schemas (Medicine, Inventory, Distribution, ClinicRequest, User, VerificationLog, etc.)
├── public/                  # Static PWA manifest, SVG/PNG app icons & founder portraits
├── scripts/                 # Guarded CLI maintenance scripts (inspect-data, seed-demo, mark-demo, provision-user, reconcile-delivered, audit-ngo-users)
├── tests/                   # 42 Vitest unit & integration test files + Playwright E2E spec
├── types/                   # Shared TypeScript interfaces and NextAuth type augmentations
├── .env.example             # Starter environment variable template
├── vercel.json              # Vercel region (bom1), API headers & daily evidence purge cron
└── package.json             # Scripts, engines (Node >=20, npm 10–11) & dependencies
```

---

## Security & Operational Notes

- Security hardening and audit fixes from Phase 0 & Phase 1 (`M-00` through `M-16b`) are documented in [`docs/REMEDIATION.md`](docs/REMEDIATION.md).
- Operational scripts in [`scripts/`](scripts/) default to dry-run mode where mutations apply and refuse non-localhost MongoDB URIs unless `--yes-i-mean-prod` or `ALLOW_NON_LOCAL_WRITES=1` is explicitly passed.

---

## Contributing & License

Contributions are welcome via fork and pull request (`feature/your-feature`). Ensure `npm run type-check`, `npm run lint`, `npm test`, and `npm run build` pass before opening a PR.

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for details.

---

## Contact

**Rachit Tiwari** — [@rachts](https://github.com/rachts) — [vitamend.org@gmail.com](mailto:vitamend.org@gmail.com)

- Repository: [github.com/rachts/vitamend-org](https://github.com/rachts/vitamend-org)
- Live Pilot: [vitamend-ngo.vercel.app](https://vitamend-ngo.vercel.app)
