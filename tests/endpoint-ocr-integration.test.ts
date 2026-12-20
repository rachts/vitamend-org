import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SAMPLE_LABEL_AMOXICILLIN } from "./fixtures/sample-labels";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  rateLimit: vi.fn(),
  checkQuotaRateLimit: vi.fn(),
  scanMedicineLabel: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.rateLimit,
  checkQuotaRateLimit: mocks.checkQuotaRateLimit,
  getClientIp: vi.fn(() => "203.0.113.10"),
}));
vi.mock("@/lib/ai/gemini-ocr", () => ({
  scanMedicineLabel: mocks.scanMedicineLabel,
  OCR_TIMEOUT_MS: 45000,
}));

import { POST } from "@/app/api/ocr/route";

function buildOcrRequest(file: File | null, headers: Record<string, string> = { referer: "http://localhost/demo" }) {
  const formData = new FormData();
  if (file) formData.append("image", file);
  return new NextRequest("http://localhost/api/ocr", {
    method: "POST",
    body: formData,
    headers,
  });
}

describe("Part B: OCR Endpoint Integration Tests (/api/ocr)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: "donor-1", email: "donor@vitamend.in", role: "donor" } });
    mocks.checkQuotaRateLimit.mockResolvedValue({ success: true, allowed: true, remaining: 19, reset: 0 });
    mocks.rateLimit.mockResolvedValue({ success: true, allowed: true, remaining: 50, reset: 0 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Acceptance claim: Oversized (>4 MB) and unsupported MIME-type uploads are rejected before reaching the Gemini Vision provider.
  // Trigger -> Process -> Observable result: 4.5 MB JPEG returns 413 LARGE_FILE; text/plain file returns 415 UNSUPPORTED_FILE; scanMedicineLabel is never called.
  // Lane: integration
  // Dependencies: Real POST /api/ocr handler, mocked auth/rateLimit/scanMedicineLabel.
  it("rejects >4 MB oversized and unsupported-MIME uploads without calling Gemini", async () => {
    const oversized = new File([new Uint8Array(4 * 1024 * 1024 + 512)], "big.jpg", { type: "image/jpeg" });
    const oversizedRes = await POST(buildOcrRequest(oversized));
    expect(oversizedRes.status).toBe(413);
    expect((await oversizedRes.json()).code).toBe("LARGE_FILE");

    const wrongType = new File(["plain text"], "notes.txt", { type: "text/plain" });
    const wrongTypeRes = await POST(buildOcrRequest(wrongType));
    expect(wrongTypeRes.status).toBe(415);
    expect((await wrongTypeRes.json()).code).toBe("UNSUPPORTED_FILE");

    expect(mocks.scanMedicineLabel).not.toHaveBeenCalled();
  });

  // Acceptance claim: Both quota checks (anonymous 5/hr, user 20/day, global 500/day) and per-IP rateLimit() enforce limits cleanly before invoking Gemini.
  // Trigger -> Process -> Observable result: Exhausted rateLimit returns 429; anonymous without /demo|/test-ocr referer returns 401; 6th anon /demo request returns 429.
  // Lane: integration
  // Dependencies: Real POST /api/ocr handler, mocked rate-limit checks and auth.
  it("enforces IP rate limiting (429) and tier quota limits cleanly", async () => {
    mocks.rateLimit.mockResolvedValueOnce({ success: false });
    const rateLimited = await POST(
      buildOcrRequest(new File([SAMPLE_LABEL_AMOXICILLIN], "med.jpg", { type: "image/jpeg" }))
    );
    expect(rateLimited.status).toBe(429);
    expect(mocks.scanMedicineLabel).not.toHaveBeenCalled();

    // Anonymous call outside /demo and /test-ocr is blocked with 401
    mocks.auth.mockResolvedValue(null);
    const unauthDirect = await POST(
      buildOcrRequest(new File([SAMPLE_LABEL_AMOXICILLIN], "med.jpg", { type: "image/jpeg" }), {})
    );
    expect(unauthDirect.status).toBe(401);

    // Anonymous /demo request whose 5/hr bucket is exhausted gets 429
    mocks.checkQuotaRateLimit
      .mockResolvedValueOnce({ success: true, allowed: true, remaining: 400, reset: 0 }) // global
      .mockResolvedValueOnce({ success: false, allowed: false, remaining: 0, reset: 0 }); // anon 5/hr
    const anonLimited = await POST(
      buildOcrRequest(new File([SAMPLE_LABEL_AMOXICILLIN], "med.jpg", { type: "image/jpeg" }), {
        referer: "http://localhost/demo",
      })
    );
    expect(anonLimited.status).toBe(429);
    expect(mocks.scanMedicineLabel).not.toHaveBeenCalled();
  });

  // Acceptance claim: Expired strip fixture (e.g., "SEP. 2026" checked on Dec 14, 2026) sets expired: true, validation.isValid: false, and needs_review: true.
  // Trigger -> Process -> Observable result: Mocked provider returns real Meganeuron fields with expiryDate "SEP. 2026" at system clock 2026-12-14 -> real validateMedicineDetails marks expired and routes needs_review: true.
  // Lane: integration
  // Dependencies: Real POST /api/ocr + real validateMedicineDetails/parseExpiryToDate, mocked scanMedicineLabel.
  it("flags an expired strip fixture ('SEP. 2026' on 2026-12-14) with expired=true and needs_review=true", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T12:00:00Z"));

    mocks.scanMedicineLabel.mockResolvedValueOnce({
      rawText: "MEGANEURON PG\nB.No. GNE240014\nEXP. SEP. 2026\nARISTO",
      confidence: 95,
      extracted: {
        medicineName: "Meganeuron",
        dosage: null,
        batchNumber: "GNE240014",
        expiryDate: "SEP. 2026",
        manufacturer: "Aristo",
        mrp: "Rs. 160",
        confidence: 95,
      },
    });

    const res = await POST(
      buildOcrRequest(new File(["sample"], "meganeuron.jpg", { type: "image/jpeg" }))
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.expired).toBe(true);
    expect(json.validation.expiryValid).toBe(false);
    expect(json.validation.isValid).toBe(false);
    expect(json.needs_review).toBe(true);
  });

  // Acceptance claim: Provider timeouts and runtime failures yield structured error responses without crashing or fabricating extracted medicine fields.
  // Trigger -> Process -> Observable result: OCR_TIMEOUT returns 504; generic upstream rejection returns 500 with success=false and no extracted payload.
  // Lane: integration
  // Dependencies: Real POST /api/ocr handler, mocked scanMedicineLabel rejection.
  it("returns safe error payloads (504/500) without fabricated extraction when Gemini fails", async () => {
    mocks.scanMedicineLabel.mockRejectedValueOnce(new Error("OCR_TIMEOUT"));
    const timeoutRes = await POST(
      buildOcrRequest(new File(["sample"], "label.jpg", { type: "image/jpeg" }))
    );
    expect(timeoutRes.status).toBe(504);
    const timeoutJson = await timeoutRes.json();
    expect(timeoutJson.success).toBe(false);
    expect(timeoutJson.code).toBe("API_ERROR");
    expect(timeoutJson.extracted).toBeUndefined();

    mocks.scanMedicineLabel.mockRejectedValueOnce(new Error("Upstream socket reset https://generativelanguage.googleapis.com/?key=SECRET"));
    const crashRes = await POST(
      buildOcrRequest(new File(["sample"], "label.jpg", { type: "image/jpeg" }))
    );
    expect(crashRes.status).toBe(500);
    const crashJson = await crashRes.json();
    expect(crashJson.success).toBe(false);
    expect(crashJson.extracted).toBeUndefined();
    expect(JSON.stringify(crashJson)).not.toContain("SECRET");
  });

  // Acceptance claim: Low confidence (<80%) still forces needs_review: true even when label fields pass format/expiry validation.
  // Trigger -> Process -> Observable result: Provider returns valid unexpired 12/2030 medicine with confidence=72 -> 200 with needs_review=true and confidence warning.
  // Lane: integration
  // Dependencies: Real POST /api/ocr + validateMedicineDetails, mocked scanMedicineLabel.
  it("sets needs_review=true when confidence is 50-79% even for unexpired valid fields", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T12:00:00Z"));

    mocks.scanMedicineLabel.mockResolvedValueOnce({
      rawText: "PARACETAMOL 500mg B.No P101 EXP 12/2030",
      confidence: 72,
      extracted: {
        medicineName: "Paracetamol",
        dosage: "500mg",
        batchNumber: "P101",
        expiryDate: "12/2030",
        manufacturer: "Cipla",
        mrp: "Rs. 25",
        confidence: 72,
      },
    });

    const res = await POST(
      buildOcrRequest(new File(["sample"], "para.jpg", { type: "image/jpeg" }))
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.validation.isValid).toBe(true);
    expect(json.expired).toBe(false);
    expect(json.needs_review).toBe(true);
  });
});
