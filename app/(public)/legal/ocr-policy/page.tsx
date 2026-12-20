import type { Metadata } from "next";
import { Lock } from "lucide-react";

export const metadata: Metadata = {
  title: "OCR Data Handling & Retention Notice | VitaMend",
  description: "Explains Gemini Vision OCR packaging label extraction, absence of automated PII redaction, and the 90-day database evidence retention period.",
};

export default function OCRDataPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#3E492B] font-sans pt-24 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-12 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3E492B]/10 text-[#3E492B] text-xs font-semibold uppercase tracking-wider">
            <Lock className="w-4 h-4 text-amber-800" /> Data Protection Standard
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-medium text-[#3E492B]">
            OCR Computer Vision Data Handling & Consent Policy
          </h1>
          <p className="text-xs font-mono text-[#3E492B]/70">OCR Pipeline: Google Gemini Vision API • HTTPS Transport (Prototype)</p>
        </div>

        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-10 space-y-6 text-sm text-[#3E492B]/80 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-lg font-serif font-medium text-[#3E492B]">1. Image OCR Data Extraction Scope</h2>
            <p>
              When a donor or volunteer uploads a photograph of pharmaceutical packaging, our optical character recognition (OCR) model extracts exclusively technical inventory metrics: medicine brand name, generic formulation, dosage strength, batch number, lot number, and printed expiration date.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-serif font-medium text-[#3E492B]">2. Donor Privacy Precautions (No Automated Redaction)</h2>
            <p>
              VitaMend does not currently run an automated ML redaction step before uploaded images are sent to the configured Gemini Vision OCR model. Please photograph only the commercial packaging, blister strip, or label—and remove or obscure any prescription slips, patient names, or personal identifiers prior to upload.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-serif font-medium text-[#3E492B]">3. 90-Day Evidence Retention &amp; Database Audit Trail</h2>
            <p>
              Submitted intake images and OCR results are stored in our application MongoDB database with a 90-day evidence expiration schedule rather than 30 days. Audit records live in standard database collections and do not constitute a cryptographic or blockchain ledger.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
