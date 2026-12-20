import type { Metadata } from "next";
import { Leaf } from "lucide-react";

export const metadata: Metadata = {
  title: "Environmental & Safe Medicine Disposal Guidance | VitaMend",
  description: "Prototype safe medicine rejection and disposal guidance referencing CPCB bio-medical waste rules and CDSCO May 2025 retailer take-back guidance.",
};

export default function SafeDisposalPage() {
  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#3E492B] font-sans pt-24 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-12 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3E492B]/10 text-[#3E492B] text-xs font-semibold uppercase tracking-wider">
            <Leaf className="w-4 h-4 text-teal-700" /> Environmental Protection Standard
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-medium text-[#3E492B]">
            Safe Biohazard & Expired Medicine Disposal Policy
          </h1>
          <p className="text-xs font-mono text-[#3E492B]/70">Guidance Ref: CPCB Bio-medical Waste Rules &amp; CDSCO May 2025 Notice (Prototype Pilot)</p>
        </div>

        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-10 space-y-6 text-sm text-[#3E492B]/80 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-lg font-serif font-medium text-[#3E492B]">1. Safe Disposal Over Household Trash</h2>
            <p>
              Flushing unused or expired pharmaceuticals down drains or throwing them into household municipal trash poses risks to waterways and contributes to antimicrobial resistance (AMR). VitaMend does not accept expired, opened, or damaged medicines for redistribution and directs donors to authorized disposal or take-back channels rather than residential bins.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-serif font-medium text-[#3E492B]">2. CPCB Rules &amp; CDSCO May 2025 Take-Back Context</h2>
            <p>
              Under CPCB Bio-medical Waste Management Rules, discarded or expired medicines are treated as cytotoxic or pharmaceutical waste for state-authorized Common Bio-medical Waste Treatment Facilities (CBWTFs). Separately, CDSCO&apos;s May 2025 guidance outlines medicine take-back and disposal pathways between retailers, suppliers, and manufacturers—it does not establish household medicine re-donation.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-serif font-medium text-[#3E492B]">3. Environmental Impact Accounting Boundary</h2>
            <p>
              While safely redistributing valid sealed medicines avoids premature wastage, VitaMend does not compute or verify lifecycle CO₂ savings in its public reporting—our public Transparency Dashboard lists CO₂ saved as &ldquo;Unavailable&rdquo; until audited product-level methodology is added.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
