<div align="center">

<h1>VitaMend</h1>

<p>Prototype AI-assisted pharmaceutical redistribution platform — bridging sealed, unexpired surplus medicine to verified charitable dispensaries and NGO partners serving patients below the poverty line across India.</p>

<p>
  <a href="https://vitamend-ngo.vercel.app/"><strong>Live Demo →</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/rachts/vitamend-org/issues/new?labels=bug&template=bug-report---.md">Report Bug</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/rachts/vitamend-org/issues/new?labels=enhancement&template=feature-request---.md">Request Feature</a>
</p>

<p>
  <img src="https://img.shields.io/github/contributors/rachts/vitamend-org?style=flat-square" alt="Contributors" />
  <img src="https://img.shields.io/github/forks/rachts/vitamend-org?style=flat-square" alt="Forks" />
  <img src="https://img.shields.io/github/stars/rachts/vitamend-org?style=flat-square" alt="Stars" />
  <img src="https://img.shields.io/github/issues/rachts/vitamend-org?style=flat-square" alt="Issues" />
  <img src="https://img.shields.io/github/license/rachts/vitamend-org?style=flat-square" alt="License" />
</p>

</div>

---

## About

Normal retail medicine prices at MRP are too high for a person below the poverty line to afford—forcing families to skip doses or buy partial strips—even as sealed, unexpired medicines go unused in cities. While affordable generic programmes such as Pradhan Mantri Bhartiya Janaushadhi Kendras (20,149 kendras stocking 2,110 medicines and 315 surgicals at 50–80% below branded MRP as of 30 June 2026, PIB/Parliament) and free government clinics come first, local availability and awareness gaps remain, and India has no organised nationwide household re-donation system (CDSCO's May 2025 guidance addresses retailer disposal take-back rather than household redistribution).

VitaMend prototypes a four-stage bridge for sealed surplus:

| Stage | What happens |
|---|---|
| **AI OCR Verification** | Configured Gemini Vision model scans medicine labels — extracting visible name, composition, batch, expiry, and manufacturer with advisory confidence scoring |
| **Pharmacist Review** | Every AI extraction routes through human and pharmacist verification before intake approval |
| **Dispensary & NGO Allocation** | Verified surplus is matched to verified charitable dispensaries and NGO partners serving poor patients free (Schedule H/H1 items require a valid prescription at dispensing) |
| **Database Audit Log** | Application database intake and delivery tracking from donor submission to partner handoff (not a cryptographic ledger) |

---

## Tech Stack

- **Framework** — Next.js 16 (App Router, Server Components)
- **Language** — TypeScript
- **Styling** — Tailwind CSS
- **Database** — MongoDB Atlas via Mongoose
- **Auth** — Auth.js v5 (Credentials, JWT, RBAC)
- **AI / OCR** — Google Gemini Flash Lite (default: `gemini-flash-lite-latest`, configurable via `GEMINI_MODEL`). In production, pinning `GEMINI_MODEL` to an exact pinned version is recommended to avoid silent model drift.
- **Rate Limiting** — Upstash Redis
- **Validation** — Zod on all API inputs

---

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────────┐
│   Donor     │────▶│  Next.js    │────▶│  MongoDB Atlas  │
│   Upload    │     │  App Router │     │  (Mongoose)     │
└─────────────┘     └──────┬──────┘     └─────────────────┘
                           │
              ┌────────────┼────────────┐
              ▼            ▼            ▼
        ┌─────────┐  ┌─────────┐  ┌──────────┐
        │ Gemini  │  │ Upstash │  │ Auth.js  │
        │  OCR    │  │  Redis  │  │   v5     │
        └─────────┘  └─────────┘  └──────────┘
```

**Key design decisions:**
- Server components for SEO and reduced client bundle
- Async AI pipeline — donations persist immediately, verified in background
- Levenshtein distance duplicate detection to block batch resubmission fraud
- Rate limiting scoped to donation and OCR endpoints

---

## Getting Started

### Prerequisites

- Node.js 20+ and npm 10+
- MongoDB Atlas cluster (or local instance)
- Upstash Redis instance
- Google Generative AI API key

```sh
node -v  # >= 20.0.0
npm -v   # >= 10.0.0
```

### Installation

```sh
# 1. Clone
git clone https://github.com/rachts/vitamend-org.git
cd vitamend-org

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env.local
# Edit .env.local — see Environment Variables below

# 4. Start dev server
npm run dev
# → http://localhost:3000
```

### Production checks

Run the same checks used before deployment:

```sh
npm run type-check
npm run lint
npm test
npm run build
```

The Dockerfile expects Next.js standalone output and can be built with:

```sh
docker build -t vitamend .
docker run --env-file .env.local -p 3000:3000 vitamend
```

For a local MongoDB-backed stack, `docker compose up --build` supplies an
internal MongoDB URI by default. Set `MONGODB_URI` explicitly when using Atlas.

### Environment Variables

```env
# Database
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/vitamend?retryWrites=true&w=majority
MONGODB_DB_NAME=vitamend

# Auth
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your-super-secret-key-min-32-chars

# AI / OCR
GEMINI_API_KEY=your-gemini-api-key

# Rate Limiting
UPSTASH_REDIS_REST_URL=https://your-url.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-token

# Optional integrations
RESEND_API_KEY=your-resend-api-key
TWILIO_AUTH_TOKEN=your-twilio-auth-token
BLOB_READ_WRITE_TOKEN=your-vercel-blob-token

# CORS (production)
ALLOWED_ORIGINS=https://vitamend.in
```

---

## Usage

### Donor Flow
1. Sign up and upload photos of surplus medicines
2. AI OCR extracts label data (name, batch, expiry, manufacturer)
3. A licensed pharmacist reviews the extraction and packaging integrity
4. Approved medicines enter the live surplus registry

### Dispensary & NGO Partner Flow
1. Register your charitable dispensary or NGO partner with valid state/operational registration
2. Report medicine shortages via the partner request queue
3. Review available verified surplus stock
4. Track allocations and dispense Schedule H/H1 medicines only against a valid prescription

### Admin / Pharmacist Dashboard
- Review AI-extracted donations pending pharmacist sign-off
- Override AI decisions when necessary
- Monitor real-time platform stats and inventory

---

## Roadmap

- [x] AI OCR medicine label scanning (configured Gemini Vision model)
- [x] Licensed pharmacist review workflow
- [x] Role-based access control (donor, volunteer, admin)
- [x] Rate limiting & Zod input validation
- [x] Real-time surplus inventory registry
- [x] Database intake and delivery audit log (non-cryptographic)
- [x] PWA manifest & offline support
- [ ] Pharmacist credential verification & admin approval queue (State Pharmacy Council license number and ID proof verification before review privileges are granted)
- [ ] SMS/email notifications for charitable dispensary and NGO allocations
- [ ] Distribution tracking & patient-treatment metrics
- [ ] Multi-language support (Hindi, Tamil, Bengali)
- [ ] Mobile app (React Native)

See [open issues](https://github.com/rachts/vitamend-org/issues) for the full list.

---

## Contributing

Contributions are welcome. To propose a change:

1. Fork the repository
2. Create a feature branch — `git checkout -b feature/your-feature`
3. Commit your changes — `git commit -m 'feat: add your feature'`
4. Push to the branch — `git push origin feature/your-feature`
5. Open a pull request

---

## License

Distributed under the MIT License. See [`LICENSE`](LICENSE) for details.

---

## Contact

**Rachit Tiwari** — [@rachts](https://github.com/rachts) — contact@vitamend.in

- Repository: [github.com/rachts/vitamend-org](https://github.com/rachts/vitamend-org)
- Live site: [vitamend-ngo.vercel.app](https://vitamend-ngo.vercel.app)
