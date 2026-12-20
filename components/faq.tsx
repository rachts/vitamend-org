"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

export interface FAQItem {
  question: string;
  answer: string;
  category?: "Eligibility" | "Verification" | "Recipients" | "Safety";
}

export const defaultFAQs: FAQItem[] = [
  {
    category: "Eligibility",
    question: "What medicines can I donate?",
    answer:
      "We accept un-opened, unexpired medicines in their original manufacturer packaging with at least 60 days of remaining shelf life. This includes sealed blister strips, foil packs, and sealed bottles of antibiotics, chronic care tablets, pain relievers, and vitamins.",
  },
  {
    category: "Eligibility",
    question: "How do I know whether a medicine is eligible?",
    answer:
      "A medicine is eligible if it is unopened, fully sealed, has a clearly legible batch number and expiry date at least 60 days in the future, and is not a controlled substance, narcotic, or unsealed syrup.",
  },
  {
    category: "Verification",
    question: "How are donated medicines checked?",
    answer:
      "When a packaging photo is uploaded, our Gemini Vision OCR pipeline extracts visible medicine name, batch number, and expiration date as advisory fields. Trained reviewers and pharmacists must manually verify seal integrity, expiry margin, and storage suitability before any item enters inventory.",
  },
  {
    category: "Recipients",
    question: "Can I find a specific medicine or Jan Aushadhi generic?",
    answer:
      "Verified surplus currently in the network appears in the Available Medicines catalog for verified charitable dispensaries and NGO partners to request. Patients seeking affordable everyday generics can also visit Pradhan Mantri Bhartiya Janaushadhi Kendras (20,149 centres across India as of 30 June 2026, offering medicines 50–80% cheaper than branded MRP).",
  },
  {
    category: "Recipients",
    question: "Who receives donated medicines?",
    answer:
      "Medicines are routed exclusively to verified charitable dispensaries and NGO partners serving poor and below-poverty-line patients free of charge. Schedule H and H1 prescription medicines are never handed directly from donor to patient and require a valid prescription at partner dispensaries.",
  },
  {
    category: "Verification",
    question: "What happens after I submit a donation?",
    answer:
      "Your submission enters our verification review queue (status 'under review'). A reviewer inspects your packaging photos and coordinates intake. Verified items move into available stock for allocation to charitable dispensaries and NGO partners.",
  },
  {
    category: "Safety",
    question: "Does VitaMend provide medical advice or replace pharmacy disposal?",
    answer:
      "No. VitaMend is a prototype logistics and redistribution technology platform—not a pharmacy or clinical provider. Do not donate expired, broken-seal, or opened packs; follow CDSCO May 2025 medicine disposal guidance and CPCB biomedical waste rules instead.",
  },
];

export function FAQSection({
  title = "Frequently Asked Questions",
  subtitle = "Common questions regarding medicine eligibility, affordability context, verification standards, and partner dispensary allocation.",
  faqs = defaultFAQs,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  faqs?: FAQItem[];
  className?: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggleFAQ = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section className={`py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto ${className}`}>
      <div className="text-center space-y-3 mb-10">
        <h2 className="text-3xl sm:text-4xl font-serif text-[#1C1A14]">{title}</h2>
        <p className="text-sm sm:text-base text-[#5C5545] max-w-xl mx-auto font-sans">{subtitle}</p>
      </div>

      <div className="space-y-3">
        {faqs.map((faq, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={faq.question}
              className="rounded-md border border-[#D8D2C4] bg-white overflow-hidden transition-colors"
            >
              <button
                onClick={() => toggleFAQ(idx)}
                className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-serif text-lg text-[#1C1A14] hover:text-[#2C3320] transition-colors"
                aria-expanded={isOpen}
              >
                <span className="flex items-center gap-3">
                  {faq.category && (
                    <span className="text-[10px] font-mono uppercase tracking-wider bg-[#F5F2EC] text-[#5C5545] px-2 py-0.5 rounded border border-[#D8D2C4] shrink-0">
                      {faq.category}
                    </span>
                  )}
                  <span>{faq.question}</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#5C5545] shrink-0 transition-transform duration-200 ${
                    isOpen ? "transform rotate-180" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div className="px-5 pb-4 pt-1 text-sm text-[#5C5545] font-sans leading-relaxed border-t border-[#D8D2C4] bg-[#F5F2EC]/50">
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-10 text-center pt-6 border-t border-[#D8D2C4] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C5545]">
        <span>Have questions not answered here?</span>
        <a
          href="mailto:vitamend.org@gmail.com"
          className="font-medium text-[#1C1A14] underline hover:text-[#2C3320] transition-colors"
        >
          vitamend.org@gmail.com
        </a>
      </div>
    </section>
  );
}
