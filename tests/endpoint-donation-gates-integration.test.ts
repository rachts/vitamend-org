import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

interface StoredMed {
  _id: { toString: () => string };
  donorId: string;
  name: string;
  batchNumber?: string;
  status: string;
  createdAt: Date;
  packagingEvidence?: { data: string; mimeType: string }[];
  verificationResult?: Record<string, unknown>;
  [key: string]: unknown;
}

const state = vi.hoisted(() => {
  process.env.GEMINI_API_KEY = "test-only-key-never-real";
  return {
    auth: vi.fn(),
    connect: vi.fn(),
    rateLimit: vi.fn(),
    generateContent: vi.fn(),
    notifyReviewers: vi.fn(),
    docs: [] as StoredMed[],
    logs: [] as Record<string, unknown>[],
  };
});

vi.mock("@/auth", () => ({ auth: state.auth }));
vi.mock("@/lib/db", () => ({
  default: state.connect,
  connectMongoose: state.connect,
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: state.rateLimit }));
vi.mock("@/lib/notifications", () => ({ notifyReviewers: state.notifyReviewers }));
vi.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(function () {
    return {
      getGenerativeModel: () => ({ generateContent: state.generateContent }),
    };
  }),
}));
vi.mock("@/models/VerificationLog", () => ({
  VerificationLog: {
    create: vi.fn(async (entry: Record<string, unknown>) => {
      state.logs.push(entry);
      return entry;
    }),
  },
}));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    create: vi.fn(async (input: Record<string, unknown>) => {
      const id = `med-${state.docs.length + 1}`;
      const doc: StoredMed = {
        ...input,
        _id: { toString: () => id },
        donorId: String(input.donorId || "donor-1"),
        name: String(input.name || ""),
        status: String(input.status || "under_review"),
        createdAt: new Date(),
      };
      state.docs.push(doc);
      return doc;
    }),
    findById: vi.fn((id: string) => ({
      select: vi.fn(async () => state.docs.find((d) => d._id.toString() === id) ?? null),
    })),
    find: vi.fn((query: Record<string, unknown>) => {
      const excludedId =
        typeof query._id === "object" && query._id !== null && "$ne" in query._id
          ? String((query._id as { $ne: unknown }).$ne)
          : null;
      const statuses =
        typeof query.status === "object" && query.status !== null && "$in" in query.status
          ? ((query.status as { $in: string[] }).$in)
          : null;
      const createdAtGte =
        typeof query.createdAt === "object" && query.createdAt !== null && "$gte" in query.createdAt
          ? ((query.createdAt as { $gte: Date }).$gte)
          : null;
      const batchFilter = typeof query.batchNumber === "string" ? query.batchNumber : null;

      const filtered = state.docs.filter((d) => {
        if (excludedId && d._id.toString() === excludedId) return false;
        if (statuses && !statuses.includes(d.status)) return false;
        if (createdAtGte && d.createdAt < createdAtGte) return false;
        if (batchFilter && d.batchNumber !== batchFilter) return false;
        return true;
      });

      return {
        select: vi.fn(() => ({
          lean: vi.fn(async () => filtered.map((d) => ({ name: d.name, batchNumber: d.batchNumber }))),
        })),
      };
    }),
    updateOne: vi.fn(async (filter: Record<string, unknown>, update: { $set?: Record<string, unknown> }) => {
      const id = String(filter._id);
      const doc = state.docs.find((d) => d._id.toString() === id);
      if (!doc) return { modifiedCount: 0 };
      const statuses =
        typeof filter.status === "object" && filter.status !== null && "$in" in filter.status
          ? ((filter.status as { $in: string[] }).$in)
          : null;
      if (statuses && !statuses.includes(doc.status)) return { modifiedCount: 0 };
      if (update.$set) Object.assign(doc, update.$set);
      return { modifiedCount: 1 };
    }),
  },
}));

import { POST } from "@/app/api/donations/route";

const VALID_JPEG = { data: "/9j/AA==", mimeType: "image/jpeg" as const };
const geminiJson = (value: unknown) => ({ response: { text: () => JSON.stringify(value) } });

function makePost(body: unknown) {
  return new NextRequest("http://localhost/api/donations", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("Part B: Donation Safety Gates & Verification Pipeline Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.docs = [];
    state.logs = [];
    state.auth.mockResolvedValue({ user: { id: "donor-1", role: "donor" } });
    state.connect.mockResolvedValue(undefined);
    state.rateLimit.mockResolvedValue({ success: true });
    state.notifyReviewers.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Acceptance claim: Expired medicines and medicines with <60 days remaining shelf life are rejected by POST /api/donations; >=60 days passes.
  // Trigger -> Process -> Observable result: Fixed clock 2026-06-01 -> past expiry ("2026-05-01") and 59-day expiry ("2026-07-30") fail 400 with zero DB writes; 61-day expiry ("2026-08-01") succeeds 200.
  // Lane: integration
  // Dependencies: Real POST /api/donations + real donationSchema/hasMinimumShelfLife, in-memory Medicine store.
  it("rejects expired medicines and <60-day shelf life, while accepting >=60 days into under_review", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-01T00:00:00.000Z"));

    const expired = await POST(makePost({ medicineName: "Med A", quantity: 5, expiryDate: "2026-05-01" }));
    expect(expired.status).toBe(400);

    const tooShort = await POST(makePost({ medicineName: "Med B", quantity: 5, expiryDate: "2026-07-30" }));
    expect(tooShort.status).toBe(400);
    expect((await tooShort.json()).details?.[0]?.message).toContain("60 days");
    expect(state.docs).toHaveLength(0);

    const validBoundary = await POST(makePost({ medicineName: "Med C", quantity: 5, expiryDate: "2026-08-01" }));
    expect(validBoundary.status).toBe(200);
    expect(await validBoundary.json()).toEqual({
      success: true,
      donationId: "med-1",
      status: "under_review",
    });
    expect(state.docs[0].status).toBe("under_review");
  });

  // Acceptance claim: New donations always enter and stay in under_review; there is no auto-approval path even with 100% OCR confidence or forged status payload.
  // Trigger -> Process -> Observable result: Caller passes status="approved" with valid packaging photo and mocked 100%-confidence clean Gemini responses -> POST + real runVerificationPipeline hold status="under_review".
  // Lane: integration
  // Dependencies: Real POST /api/donations + real runVerificationPipeline, mocked Gemini provider and in-memory DB.
  it("never auto-approves on 100% clean AI result or client-injected status='approved'", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-01T00:00:00.000Z"));

    state.generateContent
      .mockResolvedValueOnce(
        geminiJson({
          name: "Paracetamol 500mg",
          dosage: "500mg",
          batchNumber: "PCM-2026-1",
          expiryDate: "12/2030",
          manufacturer: "Cipla",
          confidence: 100,
        })
      )
      .mockResolvedValueOnce(
        geminiJson({
          isTampered: false,
          tamperConfidence: 100,
          isRecalled: false,
          recallReason: null,
          aiReasoning: "Sealed strip intact",
        })
      );

    const res = await POST(
      makePost({
        medicineName: "Paracetamol 500mg",
        quantity: 10,
        expiryDate: "12/2030",
        status: "approved",
        base64Images: [VALID_JPEG],
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("under_review");
    expect(state.docs[0].status).toBe("under_review");
    expect(state.docs[0].verificationResult?.confidence).toBe(100);
    expect(state.docs[0].verificationResult?.isDuplicate).toBe(false);
  });

  // Acceptance claim: Duplicate batch + fuzzy medicine name within 30 days is detected by Stage 3 verification, reducing confidence and flagging manual review.
  // Trigger -> Process -> Observable result: Existing med "Amoxicillin 500mg" batch "AMX-8801" created 5 days earlier -> new submission where OCR extracts misspelled "Amoxicilin 500mg" & fuzzy batch "AMX-8802" -> isDuplicate=true, duplicateMatches=1, confidence penalized by 20, status stays under_review.
  // Lane: integration
  // Dependencies: Real POST /api/donations + real runVerificationPipeline + rollingLevenshteinDistance, mocked Gemini.
  it("detects duplicate batch with fuzzy name & near-batch match inside Stage 3 pipeline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-10T00:00:00.000Z"));

    state.docs.push({
      _id: { toString: () => "med-existing" },
      donorId: "donor-9",
      name: "Amoxicillin 500mg",
      batchNumber: "AMX-8801",
      status: "under_review",
      createdAt: new Date("2026-06-05T00:00:00.000Z"),
    });

    state.generateContent
      .mockResolvedValueOnce(
        geminiJson({
          name: "Amoxicilin 500mg",
          dosage: "500mg",
          batchNumber: "AMX-8802",
          expiryDate: "12/2030",
          manufacturer: "Sun Pharma",
          confidence: 95,
        })
      )
      .mockResolvedValueOnce(
        geminiJson({
          isTampered: false,
          tamperConfidence: 95,
          isRecalled: false,
          recallReason: null,
          aiReasoning: "Clear blister pack",
        })
      );

    const res = await POST(
      makePost({
        medicineName: "Amoxicilin 500mg",
        batchNumber: "AMX-8802",
        quantity: 2,
        expiryDate: "12/2030",
        base64Images: [VALID_JPEG],
      })
    );
    expect(res.status).toBe(200);
    const saved = state.docs.find((d) => d._id.toString() === "med-2");
    expect(saved?.status).toBe("under_review");
    expect(saved?.verificationResult?.isDuplicate).toBe(true);
    expect(saved?.verificationResult?.confidence).toBe(75);
    expect(String(saved?.verificationResult?.aiReasoning)).toContain("Duplicate batch submitted recently");
  });

  // Acceptance claim: [GAP DOCUMENTED] Duplicate batch detection does not run synchronously on POST /api/donations without packaging images (nor block creation when duplicate).
  // Trigger -> Process -> Observable result: Two identical POST /api/donations requests without base64Images share the same name + batchNumber and both succeed 200.
  // Lane: integration
  // Dependencies: Real POST /api/donations handler.
  it("[GAP DOCUMENTED] does not block duplicate name+batch intake on POST /api/donations without images", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-10T00:00:00.000Z"));

    const body = {
      medicineName: "Metformin 500mg",
      batchNumber: "MET-DUPE-1",
      quantity: 10,
      expiryDate: "12/2030",
    };

    expect((await POST(makePost(body))).status).toBe(200);
    expect((await POST(makePost(body))).status).toBe(200);
    expect(state.docs).toHaveLength(2);
  });
});
