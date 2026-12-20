import React from "react";
import Link from "next/link";
import { FAQSection } from "@/components/faq";
import { TrustBadgesGroup } from "@/components/trust-badges";
import { LiveDemo } from "@/components/live-demo";
import { Shield, Activity, Building2, UploadCloud, FileCheck, Network, Truck, ArrowRight } from "lucide-react";
import connectMongoose from "@/lib/db";
import { Medicine } from "@/models/Medicine";
import { User } from "@/models/User";
import { Distribution } from "@/models/Distribution";

export default async function HomePage() {
  let medicinesCount = 0;
  let volunteersCount = 0;
  let distributionsCount = 0;

  try {
    await connectMongoose();
    const [meds, vols, dists] = await Promise.all([
      Medicine.countDocuments({ status: { $in: ["approved", "distributed"] }, isDemo: { $ne: true } }),
      User.countDocuments({ role: "volunteer", isDemo: { $ne: true } }),
      // Authoritative source of truth: Distribution tracks completed deliveries with full audit trail.
      Distribution.countDocuments({ status: "delivered", isDemo: { $ne: true } }),
    ]);
    medicinesCount = meds;
    volunteersCount = vols;
    distributionsCount = dists;
  } catch (dbErr) {
    console.warn("Could not fetch real-time homepage metrics from database:", dbErr);
  }

  return (
    <div className="w-full">
      {/* SECTION 1: HERO */}
      <section className="relative w-full bg-[#F5F2EC] border-b border-[#D8D2C4] pt-32 pb-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 flex flex-col gap-6">
            <span className="inline-flex w-fit items-center rounded-md border border-[#D8D2C4] bg-[#EDE9DF] px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-[#5C5545]">
              Prototype Pilot · Pharmacist-Reviewed Redistribution
            </span>

            <h1 className="font-serif text-[clamp(2.4rem,4.7vw,4.25rem)] text-[#1C1A14] font-normal leading-[1.1]">
              Donate Unused Medicines to Patients Who Cannot Afford Them
            </h1>

            <p className="font-sans text-base sm:text-lg text-[#5C5545] max-w-xl leading-relaxed">
              For families below the poverty line, ordinary retail medicine prices are too high—forcing skipped doses or partial strips while sealed surplus goes unused in cities. VitaMend pairs AI label scanning with pharmacist review to route sealed, unexpired medicines to verified charitable dispensaries and NGO partners serving poor patients free.
            </p>

            <div className="pt-1">
              <TrustBadgesGroup />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link href="/donate" className="bg-[#2C3320] text-white px-5 py-3 rounded-md text-sm font-medium hover:bg-[#3D4A2E] transition-colors flex items-center gap-2">
                Donate a Medicine <ArrowRight className="w-4 h-4" />
              </Link>
              <Link href="/store" className="bg-white border border-[#D8D2C4] text-[#1C1A14] px-5 py-3 rounded-md text-sm font-medium hover:bg-[#EDE9DF] transition-colors">
                View Available Medicines
              </Link>
              <Link href="/volunteer" className="bg-white border border-[#D8D2C4] text-[#1C1A14] px-5 py-3 rounded-md text-sm font-medium hover:bg-[#EDE9DF] transition-colors">
                Register as Volunteer
              </Link>
              <Link href="/clinics" className="bg-white border border-[#D8D2C4] text-[#1C1A14] px-5 py-3 rounded-md text-sm font-medium hover:bg-[#EDE9DF] transition-colors">
                Partner Dispensaries &amp; NGOs
              </Link>
            </div>

            {/* Tracked Operational Metrics */}
            <div className="grid grid-cols-3 gap-6 pt-12 mt-6 border-t border-[#D8D2C4]">
              <div className="flex flex-col">
                <span className="font-serif text-3xl sm:text-4xl text-[#1C1A14] font-medium leading-none">
                  {medicinesCount > 0 ? medicinesCount.toLocaleString() : "0"}
                </span>
                <span className="font-sans text-xs uppercase tracking-wider text-[#5C5545] mt-2">
                  Medicines Registered
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-serif text-3xl sm:text-4xl text-[#1C1A14] font-medium leading-none">
                  {distributionsCount > 0 ? distributionsCount.toLocaleString() : "0"}
                </span>
                <span className="font-sans text-xs uppercase tracking-wider text-[#5C5545] mt-2">
                  Delivered Shipments
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-serif text-3xl sm:text-4xl text-[#1C1A14] font-medium leading-none">
                  {volunteersCount > 0 ? volunteersCount.toLocaleString() : "0"}
                </span>
                <span className="font-sans text-xs uppercase tracking-wider text-[#5C5545] mt-2">
                  Active Volunteers
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#D8D2C4] rounded-lg p-6 sm:p-8">
            <h2 className="font-serif text-xl text-[#1C1A14] mb-3">Medicine Eligibility Quick Check</h2>
            <ul className="space-y-3 text-xs sm:text-sm text-[#5C5545] mb-6">
              <li className="flex items-start gap-2">
                <span className="text-emerald-700 font-bold">✓</span>
                <span>Unopened, factory-sealed blister packs, foil strips, or bottles.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-700 font-bold">✓</span>
                <span>Minimum 60 days remaining before manufacturer expiry date.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-700 font-bold">✓</span>
                <span>Clear batch numbers and manufacturing details.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-emerald-700 font-bold">✓</span>
                <span>Schedule H/H1 prescription drugs go only to dispensaries that require a valid prescription.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-red-600 font-bold">✕</span>
                <span>No opened syrups, loose tablets, cold-chain items without logs, or Schedule X narcotics (rejected by intake policy &amp; manual review).</span>
              </li>
            </ul>
            <p className="text-xs text-[#5C5545] mb-3 leading-relaxed">
              Expired or unsealed items? Follow CDSCO May 2025 disposal guidance—do not donate them.
            </p>
            <Link
              href="/donor-guide"
              className="inline-block text-xs font-medium text-[#2C3320] underline hover:text-[#3D4A2E]"
            >
              Read complete donation standards and medicine safety guide →
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 2: THE AFFORDABILITY & ACCESS GAP IN INDIA */}
      <section className="w-full bg-white py-16 px-4 sm:px-6 lg:px-8 border-b border-[#D8D2C4]">
        <div className="max-w-[1200px] mx-auto space-y-10">
          <div className="max-w-3xl space-y-2">
            <span className="font-mono text-xs uppercase tracking-wider text-[#5C5545]">
              Why VitaMend Exists
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#1C1A14]">
              When Everyday Medicine Prices Keep Treatment Out of Reach
            </h2>
            <p className="font-sans text-sm sm:text-base text-[#5C5545] leading-relaxed">
              Normal medicine prices at retail MRP are too high for a person below the poverty line to afford—leaving families to skip doses or buy partial strips while sealed packs go unused elsewhere.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-[#F5F2EC] border border-[#D8D2C4] rounded-lg p-6 flex flex-col gap-3">
              <h3 className="font-serif text-lg text-[#1C1A14]">
                The Out-of-Pocket Affordability Burden
              </h3>
              <p className="font-sans text-sm text-[#5C5545] leading-relaxed flex-1">
                Paying out of pocket for full medicine strips forces low-income households to delay care, split doses, or leave chronic prescriptions unfinished.
              </p>
              <p className="text-[11px] text-[#5C5545] border-t border-[#D8D2C4] pt-3 leading-relaxed">
                Source: Households bore 42.7% of total health expenditure out of pocket in 2023–24 (National Health Accounts), with outpatient medicines historically around three-fifths of out-of-pocket spend (2017–18 national survey).
              </p>
            </div>

            <div className="bg-[#F5F2EC] border border-[#D8D2C4] rounded-lg p-6 flex flex-col gap-3">
              <h3 className="font-serif text-lg text-[#1C1A14]">
                Start with Jan Aushadhi &amp; Public Supply
              </h3>
              <p className="font-sans text-sm text-[#5C5545] leading-relaxed flex-1">
                Jan Aushadhi makes generics 50–80% cheaper than branded MRP alongside free essential drugs in public clinics—but the exact medicine is not always in stock, and not everyone knows or can reach a kendra.
              </p>
              <a
                href="https://janaushadhi.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-[#2C3320] underline hover:text-[#3D4A2E]"
              >
                Find Jan Aushadhi Kendras (janaushadhi.gov.in) →
              </a>
              <p className="text-[11px] text-[#5C5545] border-t border-[#D8D2C4] pt-3 leading-relaxed">
                Source: 20,149 kendras stocking 2,110 medicines and 315 surgicals across India as of 30 June 2026 (PIB / Parliament 2026).
              </p>
            </div>

            <div className="bg-[#F5F2EC] border border-[#D8D2C4] rounded-lg p-6 flex flex-col gap-3">
              <h3 className="font-serif text-lg text-[#1C1A14]">
                Bridging Sealed Surplus Responsibly
              </h3>
              <p className="font-sans text-sm text-[#5C5545] leading-relaxed flex-1">
                Donation happens informally in pockets of India (such as Medicine Baba, local NGOs, and medicine banks), yet India has no organised, verified nationwide system checking batch/expiry and tracking handoff—while CDSCO&apos;s May 2025 guidance covers retail disposal take-back, not household redistribution.
              </p>
              <p className="text-[11px] text-[#5C5545] border-t border-[#D8D2C4] pt-3 leading-relaxed">
                Pilot scope: VitaMend is an early prototype. Real-world deployment would operate with licensed pharmacist partners in alignment with the State Drugs Control authority, routing verified packs only to verified charitable dispensaries and NGO partners.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: LIVE OCR DEMO */}
      <section className="w-full bg-[#EDE9DF] py-20 px-4 sm:px-6 lg:px-8 border-b border-[#D8D2C4]">
        <div className="max-w-[1100px] mx-auto flex flex-col items-center">
          <div className="mb-10 text-center max-w-2xl">
            <h2 className="font-serif text-3xl sm:text-4xl text-[#1C1A14] mb-3">
              Test Medicine Packaging Label Scanning
            </h2>
            <p className="font-sans text-sm sm:text-base text-[#5C5545]">
              Upload a photograph of medicine packaging. Our Gemini Vision OCR pipeline extracts visible medicine details, batch number, and expiry date for mandatory pharmacist review—never automated approval.
            </p>
          </div>
          <div className="w-full">
            <LiveDemo />
          </div>
        </div>
      </section>

      {/* SECTION 4: HOW VITAMEND REDISTRIBUTES MEDICINE */}
      <section className="w-full bg-[#F5F2EC] py-20 px-4 sm:px-6 lg:px-8 border-b border-[#D8D2C4]">
        <div className="max-w-[1100px] mx-auto flex flex-col items-center">
          <div className="mb-14 text-center max-w-2xl">
            <h2 className="font-serif text-3xl sm:text-4xl text-[#1C1A14] mb-3">
              How the Redistribution Process Works
            </h2>
            <p className="text-sm sm:text-base text-[#5C5545]">
              Every donated medicine follows an audited intake and review trail from donor submission to verified charitable dispensary or NGO handoff.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
            {[
              {
                step: "Step 01",
                title: "Donor Submission",
                desc: "Donors upload packaging photographs and confirm sealed condition, expiry date, and pickup or drop-off details.",
                icon: <UploadCloud size={40} className="text-[#2C3320]" strokeWidth={1.5} />,
              },
              {
                step: "Step 02",
                title: "Pharmacist Verification",
                desc: "Gemini Vision OCR extracts visible label fields while qualified pharmacists and reviewers check packaging photos and physical seals.",
                icon: <FileCheck size={40} className="text-[#2C3320]" strokeWidth={1.5} />,
              },
              {
                step: "Step 03",
                title: "Dispensary & NGO Allocation",
                desc: "Verified stock is matched against documented medicine needs submitted by verified charitable dispensaries and NGO partners serving poor patients free.",
                icon: <Network size={40} className="text-[#2C3320]" strokeWidth={1.5} />,
              },
              {
                step: "Step 04",
                title: "Logistics and Dispensing",
                desc: "Shipments carry recorded custody details to partner dispensaries, where Schedule H/H1 medicines are dispensed only against a valid prescription.",
                icon: <Truck size={40} className="text-[#2C3320]" strokeWidth={1.5} />,
              },
            ].map((card, i) => (
              <div key={i} className="bg-white border border-[#D8D2C4] rounded-lg p-6 flex flex-col gap-4">
                <div className="w-12 h-12 rounded-md bg-[#EDE9DF] flex items-center justify-center">
                  {card.icon}
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-xs text-[#5C5545] uppercase tracking-wider">
                    {card.step}
                  </span>
                  <h3 className="font-serif text-xl text-[#1C1A14]">
                    {card.title}
                  </h3>
                  <p className="font-sans text-sm text-[#5C5545] leading-relaxed mt-1">
                    {card.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-wrap justify-center gap-4">
            <Link href="/donate" className="bg-[#2C3320] text-white px-5 py-2.5 rounded-md text-sm font-medium hover:bg-[#3D4A2E] transition-colors flex items-center gap-2">
              Donate a Medicine <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/donor-guide" className="bg-white border border-[#D8D2C4] text-[#1C1A14] px-5 py-2.5 rounded-md text-sm font-medium hover:bg-[#EDE9DF] transition-colors">
              Read Donor Guide
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 5: SAFETY & STANDARDS */}
      <section className="w-full bg-[#F5F2EC] py-20 px-4 sm:px-6 lg:px-8 border-b border-[#D8D2C4]">
        <div className="max-w-[1100px] mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="flex flex-col gap-3 border-t border-[#D8D2C4] pt-6">
            <Shield size={24} className="text-[#2C3320]" />
            <h3 className="font-serif text-lg text-[#1C1A14]">
              Mandatory Expiry Screening
            </h3>
            <p className="font-sans text-sm text-[#5C5545] leading-relaxed">
              Medicines expiring within 60 days—or missing clear batch and expiry dates—are excluded from intake so partner dispensaries have usable dispensing time.
            </p>
          </div>

          <div className="flex flex-col gap-3 border-t border-[#D8D2C4] pt-6">
            <Activity size={24} className="text-[#2C3320]" />
            <h3 className="font-serif text-lg text-[#1C1A14]">
              Prescription-Gated Dispensary Handoff
            </h3>
            <p className="font-sans text-sm text-[#5C5545] leading-relaxed">
              Schedule H and H1 prescription medicines are never given directly to patients by donors. Stock flows through verified charitable dispensaries and NGO partners requiring a valid prescription.
            </p>
          </div>

          <div className="flex flex-col gap-3 border-t border-[#D8D2C4] pt-6">
            <Building2 size={24} className="text-[#2C3320]" />
            <h3 className="font-serif text-lg text-[#1C1A14]">
              Safe Biohazard &amp; Take-Back Disposal
            </h3>
            <p className="font-sans text-sm text-[#5C5545] leading-relaxed">
              Damaged, unsealed, or expired medicines are ineligible for redistribution. Dispose of them responsibly via CDSCO May 2025 medicine take-back guidance and CPCB biomedical waste rules—never household trash.
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 6: FAQS */}
      <FAQSection />

      {/* SECTION 7: ACTION CALLOUT BANNER */}
      <section className="w-full bg-[#F5F2EC] py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1100px] mx-auto rounded-lg border border-[#D8D2C4] bg-[#2C3320] text-white p-8 sm:p-12 text-center space-y-6">
          <h2 className="text-3xl sm:text-4xl font-serif font-medium text-white">
            Turn Sealed Surplus into Free Care for Patients Who Need It
          </h2>
          <p className="text-sm sm:text-base text-[#EDE9DF] max-w-xl mx-auto font-sans leading-relaxed">
            Donate unopened, unexpired medicines, volunteer for packaging verification review, or submit medicine requests for your charitable dispensary or NGO.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/donate" className="bg-white text-[#2C3320] hover:bg-[#F5F2EC] px-5 py-2.5 rounded-md text-sm font-medium transition-colors">
              Donate a Medicine
            </Link>
            <Link href="/volunteer" className="border border-white/40 text-white hover:bg-white/10 px-5 py-2.5 rounded-md text-sm font-medium transition-colors">
              Register as Volunteer
            </Link>
            <Link href="/clinics" className="border border-white/40 text-white hover:bg-white/10 px-5 py-2.5 rounded-md text-sm font-medium transition-colors">
              Partner Dispensaries &amp; NGOs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
