import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FAQSection } from "@/components/faq";
import { TrustBadge, TrustBadgesGroup } from "@/components/trust-badges";
import {
  ShieldCheck,
  Award,
  Heart,
  Target,
  Users,
  Building2,
  Cpu,
  UserCheck,
  FileText,
  ArrowRight,
  Sparkles,
} from "lucide-react";

export const metadata: Metadata = {
  title: "About VitaMend | Mission, Team & Healthcare Governance",
  description:
    "Learn about VitaMend's AI-driven pharmaceutical redistribution platform, our leadership team, medical advisory board, and medicine safety guidelines.",
};

const leadershipTeam = [
  {
    name: "Rachit Tiwari",
    role: "Founder",
    bio: "Building VitaMend to help sealed surplus medicines reach patients below the poverty line through verified charitable dispensaries and NGO partners.",
    image: "/founder_new.jpg",
  },
  {
    name: "Nandini Dubey",
    role: "Co-Founder & CTO",
    bio: "Architecting the AI OCR verification pipeline and platform infrastructure.",
    image: "/images/nandini.jpeg",
  },
];

const medicalAdvisors: { name: string; specialty: string; institution: string }[] = [
  // EMPTY until signed advisory agreements are in place.
  // DO NOT add fake names or unverified institutional affiliations.
];

const partnerOrganizations: { name: string; category: string; badge: string }[] = [
  // Only add organizations after written partnership agreements exist.
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#3E492B] font-sans pt-24 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-16">
        {/* Hero Section */}
        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-12 space-y-6 text-center max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3E492B]/10 text-[#3E492B] text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-4 h-4 text-[#3E492B]" /> About VitaMend Foundation
          </div>

          <h1 className="text-3xl sm:text-5xl font-serif font-medium tracking-tight text-[#3E492B]">
            Redefining the Lifecycle of Care.
          </h1>

          <p className="text-base sm:text-lg text-[#3E492B]/80 leading-relaxed font-sans max-w-2xl mx-auto">
            VitaMend is a prototype AI-assisted pharmaceutical redistribution platform. We bridge sealed, unexpired surplus medicine to verified charitable dispensaries and NGO partners serving patients below the poverty line free.
          </p>

          <div className="pt-2 flex justify-center">
            <TrustBadgesGroup />
          </div>
        </div>

        {/* Mission & Vision Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 space-y-4">
            <div className="w-12 h-12 rounded-md bg-[#3E492B] text-white flex items-center justify-center">
              <Target className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-serif font-medium text-[#3E492B]">Our Mission</h2>
            <p className="text-sm text-[#3E492B]/80 leading-relaxed">
              To reduce preventable waste of sealed, unexpired medicines while helping verified charitable dispensaries and NGO partners reach families who cannot afford retail MRP prices.
            </p>
          </div>

          <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 space-y-4">
            <div className="w-12 h-12 rounded-md bg-[#3E492B] text-white flex items-center justify-center">
              <Heart className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-serif font-medium text-[#3E492B]">Our Vision</h2>
            <p className="text-sm text-[#3E492B]/80 leading-relaxed">
              A healthcare ecosystem where no usable, non-expired medicine is ever incinerated or discarded while a patient goes untreated due to stockouts.
            </p>
          </div>
        </div>

        {/* Story & Core Values */}
        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-10 space-y-8">
          <div className="max-w-3xl space-y-3">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#3E492B]/70">
              ORIGIN STORY
            </span>
            <h2 className="text-3xl font-serif font-medium text-[#3E492B]">Why We Built VitaMend</h2>
            <p className="text-sm sm:text-base text-[#3E492B]/80 leading-relaxed">
              Normal retail medicine prices are often too high for a person below the poverty line—leading families to skip doses or buy partial strips—while sealed, unexpired medicines go unused in cities. Although Jan Aushadhi Kendras provide generics 50–80% cheaper than branded MRP (20,149 kendras as of 30 June 2026, PIB/Parliament) and informal medicine banks exist in pockets, India has no organised nationwide system for verified household re-donation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-[#DDD8CF]">
            <div className="space-y-2">
              <h4 className="font-serif text-lg font-medium text-[#3E492B]">1. Safety First</h4>
              <p className="text-xs text-[#3E492B]/70 leading-relaxed">
                Multi-layer workflow pairing Gemini Vision OCR extraction with mandatory human and pharmacist review.
              </p>
            </div>
            <div className="space-y-2">
              <h4 className="font-serif text-lg font-medium text-[#3E492B]">2. Full Transparency</h4>
              <p className="text-xs text-[#3E492B]/70 leading-relaxed">
                Recorded database audit trail tracking donated packs from submission to partner dispensary or NGO handoff.
              </p>
            </div>
            <div className="space-y-2">
              <h4 className="font-serif text-lg font-medium text-[#3E492B]">3. Safe Disposal Guidance</h4>
              <p className="text-xs text-[#3E492B]/70 leading-relaxed">
                Expired, broken-seal, or ineligible items are rejected and signposted to CDSCO May 2025 &amp; CPCB disposal guidance.
              </p>
            </div>
          </div>
        </div>

        {/* Verification Workflow Diagram */}
        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-10 space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#3E492B]/70">
              SECURITY ARCHITECTURE
            </span>
            <h2 className="text-3xl font-serif font-medium text-[#3E492B]">4-Step Safety Verification Workflow</h2>
            <p className="text-xs sm:text-sm text-[#3E492B]/80">
              How intake screening, human review, and partner dispensary routing operate from submission to handoff.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
            {[
              { step: "01", title: "Donor Label Scan", desc: "Computer vision OCR extracts visible medicine name, batch, and expiry date.", icon: Cpu },
              { step: "02", title: "Advisory Safety Screening", desc: "Checks 60-day minimum expiry buffer, duplicate batches, and manual review flags.", icon: ShieldCheck },
              { step: "03", title: "Pharmacist Sign-Off", desc: "Pharmacist and trained reviewers verify physical packaging integrity and batch details.", icon: UserCheck },
              { step: "04", title: "Dispensary & NGO Dispatch", desc: "Matched routing to verified charitable dispensaries and NGO partners.", icon: Building2 },
            ].map((s) => (
              <div key={s.step} className="p-5 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-[#3E492B] bg-white px-2 py-0.5 rounded border border-[#DDD8CF]">
                    STEP {s.step}
                  </span>
                  <s.icon className="w-5 h-5 text-[#3E492B]/70" />
                </div>
                <h4 className="font-serif text-base font-medium text-[#3E492B]">{s.title}</h4>
                <p className="text-xs text-[#3E492B]/70 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Leadership Team */}
        <div id="team" className="space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#3E492B]/70">
              LEADERSHIP & OPERATIONS
            </span>
            <h2 className="text-3xl font-serif font-medium text-[#3E492B]">Meet Our Team</h2>
            <p className="text-sm text-[#3E492B]/80 max-w-xl mx-auto">
              Engineers, pharmacists, and health policy advocates committed to equitable care distribution.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {leadershipTeam.map((member) => (
              <div key={member.name} className="rounded-lg border border-[#DDD8CF] bg-white p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="relative w-full aspect-square rounded-md overflow-hidden bg-[#F5F2EC] border border-[#DDD8CF] flex items-center justify-center">
                    {member.image ? (
                      <Image
                        src={member.image}
                        alt={member.name}
                        width={300}
                        height={300}
                        unoptimized
                        className="w-full h-full object-cover grayscale-[30%] hover:grayscale-0 transition-all duration-500"
                      />
                    ) : (
                      <div className="text-center p-4">
                        <Users className="w-10 h-10 mx-auto text-[#3E492B]/40 mb-1" />
                        <span className="text-xs font-mono text-[#3E492B]/60">VERIFIED LEAD</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="font-serif text-lg font-medium text-[#3E492B]">{member.name}</h3>
                    <p className="text-xs font-mono font-medium text-[#3E492B]/70 mt-0.5">{member.role}</p>
                  </div>

                  <p className="text-xs text-[#3E492B]/80 leading-relaxed">{member.bio}</p>
                </div>

                <div className="pt-3 border-t border-[#DDD8CF]/60 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#3E492B]/70">
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    STATUS: ACTIVE
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#3E492B]/10 text-[#3E492B] border border-[#3E492B]/20 text-[10px] font-sans font-medium">
                    Verified Lead
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Medical Advisory Board & Partners */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Medical Advisors */}
          <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 space-y-6">
            <div>
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#3E492B]/70">
                CLINICAL ADVISORY
              </span>
              <h3 className="text-2xl font-serif font-medium text-[#3E492B] mt-1">Medical Advisory Board</h3>
            </div>

            <div className="space-y-4">
              {medicalAdvisors.length === 0 ? (
                <div className="p-4 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/40 text-xs text-[#3E492B]/70 italic">
                  Advisory panel onboarding in progress. Formal advisory agreements are currently being finalized.
                </div>
              ) : (
                medicalAdvisors.map((adv) => (
                  <div key={adv.name} className="p-4 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/40 space-y-1">
                    <h4 className="font-serif text-base font-medium text-[#3E492B]">{adv.name}</h4>
                    <p className="text-xs text-[#3E492B]/80">{adv.specialty}</p>
                    <p className="text-[11px] font-mono text-[#3E492B]/60">{adv.institution}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Partner Organizations */}
          <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 space-y-6">
            <div>
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#3E492B]/70">
                ECOSYSTEM PARTNERS
              </span>
              <h3 className="text-2xl font-serif font-medium text-[#3E492B] mt-1">Partner Networks</h3>
            </div>

            <div className="space-y-4">
              {partnerOrganizations.length === 0 ? (
                <div className="p-4 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/40 text-xs text-[#3E492B]/70 italic">
                  Verified charitable dispensaries and NGO partner organisations onboarding under pilot MoUs.
                </div>
              ) : (
                partnerOrganizations.map((org) => (
                  <div key={org.name} className="p-4 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/40 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="font-serif text-base font-medium text-[#3E492B]">{org.name}</h4>
                      <p className="text-xs text-[#3E492B]/70">{org.category}</p>
                    </div>
                    <span className="text-[10px] font-mono bg-white px-2.5 py-1 rounded border border-[#DDD8CF] text-[#3E492B]/80 shrink-0">
                      {org.badge}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Registration & Prototype Governance Details */}
        <div id="cdsco" className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#DDD8CF]">
            <div>
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#3E492B]/70">
                PILOT GOVERNANCE
              </span>
              <h3 className="text-2xl font-serif font-medium text-[#3E492B] mt-1">Registration &amp; Regulatory Boundary</h3>
            </div>
            <TrustBadge variant="cdsco" size="lg" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-[#3E492B]/80">
            <div className="space-y-2">
              <h4 className="font-serif text-base font-medium text-[#3E492B] flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#3E492B]" /> NGO Registration
              </h4>
              <p className="leading-relaxed">
                An initiative working toward Section 8 non-profit registration under the Indian Companies Act, 2013.
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="font-serif text-base font-medium text-[#3E492B] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#3E492B]" /> Regulatory Awareness &amp; Safe Disposal
              </h4>
              <p className="leading-relaxed">
                VitaMend is a pilot prototype with no government certification or CDSCO approval. Real-world deployment would operate with licensed pharmacist partners and in alignment with the State Drugs Control authority—requiring valid prescriptions for Schedule H/H1 items at partner dispensaries and following CPCB &amp; CDSCO May 2025 disposal guidance for unusable items.
              </p>
            </div>
          </div>
        </div>

        {/* FAQ Section */}
        <FAQSection />

        {/* Bottom CTA Banner */}
        <div className="rounded-lg border border-[#DDD8CF] bg-[#3E492B] text-white p-8 sm:p-12 text-center space-y-6">
          <h2 className="text-3xl sm:text-4xl font-serif font-medium text-white">Join the Care Redistribution Network</h2>
          <p className="text-sm sm:text-base text-white/80 max-w-xl mx-auto font-sans">
            Whether you are an individual donor, pharmacist, volunteer reviewer, or charitable dispensary or NGO partner, your help makes medicines more accessible.
          </p>
          <div className="flex flex-wrap justify-center gap-4 pt-2">
            <Link href="/donate" className="btn-primary bg-white text-[#3E492B] hover:bg-white/90 px-6 py-3 text-xs">
              Donate Surplus Medicine <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/volunteer" className="btn-secondary border-white/40 text-white hover:bg-white/10 px-6 py-3 text-xs">
              Become a Volunteer
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
