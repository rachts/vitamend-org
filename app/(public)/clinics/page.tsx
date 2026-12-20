"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Building2,
  Package,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  Plus,
  X,
  FileCheck,
  MapPin,
  Loader2,
  AlertCircle,
} from "lucide-react";

interface PublicClinicQueueItem {
  _id?: string;
  clinicName: string;
  city?: string;
  medicineNeeded?: string;
  quantityNeeded?: number;
  urgency?: string;
  status: string;
}

export default function ClinicsPage() {
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [queueItems, setQueueItems] = useState<PublicClinicQueueItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);

  // Requirement Form State
  const [reqForm, setReqForm] = useState({
    clinicName: "",
    licenseNo: "",
    contactPerson: "",
    email: "",
    medicineNeeded: "",
    quantityNeeded: "",
    urgency: "HIGH",
    city: "",
  });

  useEffect(() => {
    async function loadQueue() {
      try {
        const res = await fetch("/api/clinics/request");
        const data = await res.json();
        if (data.success && Array.isArray(data.requests)) {
          setQueueItems(data.requests);
        }
      } catch (err) {
        console.error("Failed to load clinic queue:", err);
      } finally {
        setLoadingQueue(false);
      }
    }
    loadQueue();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setReqForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const payload = {
        clinicName: reqForm.clinicName,
        licenseNo: reqForm.licenseNo,
        contactPerson: reqForm.contactPerson,
        email: reqForm.email,
        city: reqForm.city || undefined,
        medicineNeeded: isRequestModalOpen ? reqForm.medicineNeeded : undefined,
        quantityNeeded: isRequestModalOpen && reqForm.quantityNeeded ? Number(reqForm.quantityNeeded) : undefined,
        urgency: isRequestModalOpen ? reqForm.urgency : undefined,
        type: isRequestModalOpen ? "shortage_report" : "registration",
      };

      const res = await fetch("/api/clinics/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to submit request");
      }

      setIsRequestModalOpen(false);
      setIsRegisterModalOpen(false);
      setReqForm({
        clinicName: "",
        licenseNo: "",
        contactPerson: "",
        email: "",
        medicineNeeded: "",
        quantityNeeded: "",
        urgency: "HIGH",
        city: "",
      });
      setSubmittedNotice(
        isRequestModalOpen
          ? "Your partner shortage request has been recorded. Our coordination team will review available surplus."
          : "Your partner dispensary or NGO credentials have been submitted for verification."
      );
      setTimeout(() => setSubmittedNotice(null), 6000);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "An error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#3E492B] font-sans pt-24 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-12">
        {/* Notice Toast */}
        {submittedNotice && (
          <div className="fixed top-20 right-6 z-50 bg-[#3E492B] text-white px-4 py-3 rounded-md flex items-center gap-2 font-medium text-xs border border-[#DDD8CF]">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{submittedNotice}</span>
          </div>
        )}

        {/* Hero Section */}
        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-12 relative overflow-hidden flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3E492B]/10 text-[#3E492B] text-xs font-semibold uppercase tracking-wider">
              <Building2 className="w-4 h-4" /> Dispensary &amp; NGO Partner Portal
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-medium tracking-tight text-[#3E492B]">
              Medicine Allocation for Charitable Dispensaries &amp; NGOs
            </h1>
            <p className="text-base text-[#3E492B]/80 leading-relaxed font-sans">
              Connect your charitable dispensary or NGO partner to verified surplus inventory so patients below the poverty line can receive essential medicines free under medical supervision.
            </p>

            <div className="pt-3 flex flex-wrap items-center gap-3">
              <button
                onClick={() => setIsRequestModalOpen(true)}
                className="btn-primary text-xs px-5 py-3 flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> Report Urgent Shortage
              </button>
              <Link href="/store" className="btn-secondary text-xs px-5 py-3 flex items-center gap-2">
                <Package className="w-4 h-4" /> Browse Live Available Stock
              </Link>
            </div>
          </div>

          {/* Quick Stat Badge */}
          <div className="w-full lg:w-80 rounded-lg border border-[#DDD8CF] bg-[#F5F2EC] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono font-medium uppercase tracking-wider text-[#3E492B]/70">
                NETWORK STATUS
              </span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <div>
              <p className="text-3xl font-serif font-medium text-[#3E492B]">100% Free</p>
              <p className="text-xs text-[#3E492B]/70 mt-1">Direct redistribution to verified charitable dispensaries and NGO partners</p>
            </div>
            <div className="pt-3 border-t border-[#DDD8CF] text-[11px] font-mono text-[#3E492B]/70 flex justify-between">
              <span>PROTOTYPE NETWORK</span>
              <span>RX GATE: SCH. H/H1</span>
            </div>
          </div>
        </div>

        {/* Priority Queue & Live Allocations */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Priority Shortage Queue */}
          <div className="lg:col-span-2 rounded-lg border border-[#DDD8CF] bg-white p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#DDD8CF]">
              <div>
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#3E492B]/70">
                  ROUTING QUEUE
                </span>
                <h2 className="text-2xl font-serif font-medium text-[#3E492B] mt-1">Partner Dispensary &amp; NGO Request Queue</h2>
              </div>
              <button
                onClick={() => setIsRequestModalOpen(true)}
                className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5 shrink-0"
              >
                Submit Shortage Form <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {loadingQueue ? (
              <div className="p-8 text-center text-xs text-[#3E492B]/60 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading shortage queue...
              </div>
            ) : queueItems.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-[#DDD8CF] rounded-md bg-[#F5F2EC]/40 space-y-2">
                <Package className="w-8 h-8 text-[#3E492B]/40 mx-auto" />
                <p className="font-serif text-base text-[#3E492B]">No Active Public Shortages in Queue</p>
                <p className="text-xs text-[#3E492B]/70 max-w-md mx-auto">
                  Verified charitable dispensaries and NGO partners can submit medicine deficit requests using the shortage form.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {queueItems.map((q, idx) => (
                  <div key={q._id || idx} className="p-4 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-serif text-base font-medium text-[#3E492B]">{q.clinicName}</span>
                        {q.city && (
                          <span className="text-[10px] font-mono text-[#3E492B]/60 flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {q.city}
                          </span>
                        )}
                      </div>
                      {q.medicineNeeded && (
                        <p className="text-[#3E492B]/80 font-mono">
                          Needed: {q.medicineNeeded} {q.quantityNeeded ? `(${q.quantityNeeded} units)` : ""}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {q.urgency && (
                        <span className="text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded uppercase">
                          {q.urgency}
                        </span>
                      )}
                      <span className="text-[10px] font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded uppercase">
                        {q.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Partner Registration Card */}
          <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-md bg-[#3E492B] text-white flex items-center justify-center">
                <FileCheck className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-serif font-medium text-[#3E492B]">Register Your Dispensary or NGO</h3>
              <p className="text-xs text-[#3E492B]/80 leading-relaxed">
                Verified charitable dispensaries and NGO partners serving poor patients free receive surplus medicine updates and allocation matching.
              </p>
            </div>

            <div className="pt-4 border-t border-[#DDD8CF] space-y-3">
              <button
                onClick={() => setIsRegisterModalOpen(true)}
                className="btn-primary w-full justify-center text-xs py-3"
              >
                Register Partner Credentials
              </button>
              <p className="text-[11px] text-[#3E492B]/60 text-center font-mono">Requires valid dispensary / NGO or state medical registration</p>
            </div>
          </div>
        </div>

        {/* Verification Protocol Diagram */}
        <div className="rounded-lg border border-[#DDD8CF] bg-white p-8 sm:p-10 space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#3E492B]/70">
              PATIENT SAFEGUARDS
            </span>
            <h2 className="text-3xl font-serif font-medium text-[#3E492B]">How We Protect Partner Patients</h2>
            <p className="text-xs sm:text-sm text-[#3E492B]/80">
              Every medicine dispatched to a charitable dispensary or NGO partner comes with recorded verification history.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 text-xs text-[#3E492B]/80">
            <div className="p-5 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/50 space-y-2">
              <ShieldCheck className="w-6 h-6 text-emerald-700" />
              <h4 className="font-serif text-base font-medium text-[#3E492B]">1. Factory Seal Checked</h4>
              <p className="leading-relaxed">Under intake policy and physical inspection, only intact sealed blister packs and bottles are eligible; loose pills are rejected.</p>
            </div>

            <div className="p-5 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/50 space-y-2">
              <Clock className="w-6 h-6 text-[#3E492B]" />
              <h4 className="font-serif text-base font-medium text-[#3E492B]">2. 60+ Days Shelf Life</h4>
              <p className="leading-relaxed">Minimum expiry checks ensure partner dispensaries have usable time for prescription dispensing.</p>
            </div>

            <div className="p-5 rounded-md border border-[#DDD8CF] bg-[#F5F2EC]/50 space-y-2">
              <CheckCircle2 className="w-6 h-6 text-teal-700" />
              <h4 className="font-serif text-base font-medium text-[#3E492B]">3. Pharmacist Sign-Off &amp; Rx Rule</h4>
              <p className="leading-relaxed">Pharmacist review recorded before dispatch; Schedule H/H1 items require a valid prescription at dispensing.</p>
            </div>
          </div>
        </div>

        {/* Modal: Report Urgent Requirement or Register Dispensary/NGO */}
        {(isRequestModalOpen || isRegisterModalOpen) && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
            <div className="w-full max-w-lg rounded-lg border border-[#DDD8CF] bg-[#F5F2EC] p-6 space-y-5 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-[#DDD8CF]">
                <div>
                  <h3 className="text-lg font-serif font-medium text-[#3E492B]">
                    {isRequestModalOpen ? "Report Urgent Medicine Deficit" : "Register Partner Credentials"}
                  </h3>
                  <p className="text-xs text-[#3E492B]/70">
                    {isRequestModalOpen
                      ? "Submit medicine deficit requests for partner matching."
                      : "Register your charitable dispensary or NGO to receive verified surplus allocations."}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setIsRequestModalOpen(false);
                    setIsRegisterModalOpen(false);
                    setErrorMessage(null);
                  }}
                  className="text-[#3E492B]/60 hover:text-[#3E492B] p-1 rounded-lg hover:bg-white/60 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {errorMessage && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="font-medium text-[#3E492B]">Dispensary / NGO Name *</label>
                    <input
                      type="text"
                      name="clinicName"
                      placeholder="e.g. Seva Charitable Dispensary"
                      value={reqForm.clinicName}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-lg border border-[#DDD8CF] bg-white text-[#3E492B]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-[#3E492B]">Registration / License No *</label>
                    <input
                      type="text"
                      name="licenseNo"
                      placeholder="e.g. REG-DL-4412"
                      value={reqForm.licenseNo}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-lg border border-[#DDD8CF] bg-white text-[#3E492B]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-[#3E492B]">City / District *</label>
                    <input
                      type="text"
                      name="city"
                      placeholder="e.g. New Delhi"
                      value={reqForm.city}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-lg border border-[#DDD8CF] bg-white text-[#3E492B]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-[#3E492B]">Contact Person / Pharmacist or Director *</label>
                    <input
                      type="text"
                      name="contactPerson"
                      placeholder="e.g. Dr. Priya Sharma"
                      value={reqForm.contactPerson}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-lg border border-[#DDD8CF] bg-white text-[#3E492B]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-[#3E492B]">Official Email Address *</label>
                    <input
                      type="email"
                      name="email"
                      placeholder="dispensary@partner-ngo.org"
                      value={reqForm.email}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 rounded-lg border border-[#DDD8CF] bg-white text-[#3E492B]"
                      required
                    />
                  </div>

                  {isRequestModalOpen && (
                    <>
                      <div className="space-y-1">
                        <label className="font-medium text-[#3E492B]">Medicine Needed *</label>
                        <input
                          type="text"
                          name="medicineNeeded"
                          placeholder="e.g. Amoxicillin 500mg"
                          value={reqForm.medicineNeeded}
                          onChange={handleInputChange}
                          className="w-full px-3 py-2 rounded-lg border border-[#DDD8CF] bg-white text-[#3E492B]"
                          required
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-medium text-[#3E492B]">Quantity Needed (Units) *</label>
                        <input
                          type="number"
                          name="quantityNeeded"
                          placeholder="e.g. 200"
                          value={reqForm.quantityNeeded}
                          onChange={handleInputChange}
                          className="w-full px-3 py-2 rounded-lg border border-[#DDD8CF] bg-white text-[#3E492B]"
                          required
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="font-medium text-[#3E492B]">Urgency Level *</label>
                        <select
                          name="urgency"
                          value={reqForm.urgency}
                          onChange={handleInputChange}
                          className="w-full px-3 py-2 rounded-lg border border-[#DDD8CF] bg-white text-[#3E492B]"
                        >
                          <option value="CRITICAL">Critical (Immediate stockout)</option>
                          <option value="HIGH">High (Within 7 days)</option>
                          <option value="MEDIUM">Medium (Within 30 days)</option>
                          <option value="LOW">Low (Routine replenish)</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>

                <div className="pt-4 border-t border-[#DDD8CF] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRequestModalOpen(false);
                      setIsRegisterModalOpen(false);
                      setErrorMessage(null);
                    }}
                    className="btn-secondary text-xs px-4 py-2"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary text-xs px-5 py-2 flex items-center gap-2 disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Submitting...
                      </>
                    ) : isRequestModalOpen ? (
                      "Submit Shortage Request"
                    ) : (
                      "Register Partner Credentials"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
