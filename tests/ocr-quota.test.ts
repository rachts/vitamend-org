import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/ocr/route";
import { scanMedicineLabel } from "@/lib/ai/gemini-ocr";
import { logger } from "@/lib/logger";

const { mockAuth, mockCheckQuota } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockCheckQuota: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/lib/ai/gemini-ocr", () => ({
  scanMedicineLabel: vi.fn(),
  OCR_TIMEOUT_MS: 45000,
}));
vi.mock("@/lib/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/rate-limit")>();
  return {
    ...actual,
    checkQuotaRateLimit: mockCheckQuota,
  };
});

function createMockRequest(url: string, headers: Record<string, string> = {}) {
  const form = new FormData();
  form.append("image", new File(["sample packaging bytes"], "sample.jpg", { type: "image/jpeg" }));
  const reqHeaders = new Headers(headers);
  return new NextRequest(url, { method: "POST", body: form, headers: reqHeaders });
}

describe("M-11 OCR Quota & Access Control", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckQuota.mockResolvedValue({ success: true, allowed: true, remaining: 10, reset: Date.now() + 60000 });
    vi.mocked(scanMedicineLabel).mockResolvedValue({
      rawText: "Paracetamol 500mg Batch: B123 Exp: 2028-01",
      confidence: 95,
      extracted: {
        confidence: 95,
        medicineName: "Paracetamol",
        dosage: "500mg",
        batchNumber: "B123",
        expiryDate: "2028-01",
        manufacturer: "PharmaCorp",
        mrp: "Rs. 50",
        composition: [{ ingredient: "Paracetamol", strength: "500mg" }],
      },
    });
  });

  it("rejects unauthenticated POST to /api/ocr outside /test-ocr and /demo with 401", async () => {
    mockAuth.mockResolvedValue(null);
    const req = createMockRequest("http://localhost:3000/api/ocr");
    const res = await POST(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.success).toBe(false);
  });

  it("permits unauthenticated POST from /test-ocr with 200, but rejects 6th request within hour with 429", async () => {
    mockAuth.mockResolvedValue(null);
    const req = createMockRequest("http://localhost:3000/test-ocr");

    // First request allowed
    mockCheckQuota.mockResolvedValueOnce({ success: true, allowed: true, remaining: 4, reset: Date.now() + 3600000 }) // global
                  .mockResolvedValueOnce({ success: true, allowed: true, remaining: 4, reset: Date.now() + 3600000 }); // anon
    const res1 = await POST(req);
    expect(res1.status).toBe(200);

    // 6th request rejected by anon bucket
    mockCheckQuota.mockResolvedValueOnce({ success: true, allowed: true, remaining: 10, reset: Date.now() + 3600000 }) // global
                  .mockResolvedValueOnce({ success: false, allowed: false, remaining: 0, reset: Date.now() + 3600000 }); // anon
    const res6 = await POST(req);
    expect(res6.status).toBe(429);
    const json = await res6.json();
    expect(json.error).toContain("Anonymous OCR limit exceeded");
  });

  it("enforces 20/day user quota for authenticated callers and rejects 21st with 429", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", email: "donor@vitamend.org" } });
    const req = createMockRequest("http://localhost:3000/api/ocr");

    // 21st request rejected by user bucket
    mockCheckQuota.mockResolvedValueOnce({ success: true, allowed: true, remaining: 100, reset: Date.now() + 86400000 }) // global
                  .mockResolvedValueOnce({ success: false, allowed: false, remaining: 0, reset: Date.now() + 86400000 }); // user
    const res = await POST(req);
    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json.error).toContain("Daily user OCR quota exceeded");
  });

  it("returns 503 when global daily OCR counter exceeds OCR_DAILY_CAP", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", email: "donor@vitamend.org" } });
    const req = createMockRequest("http://localhost:3000/api/ocr");

    // Global cap exceeded
    mockCheckQuota.mockResolvedValueOnce({ success: false, allowed: false, remaining: 0, reset: Date.now() + 86400000 });
    const res = await POST(req);
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.error).toContain("Daily global OCR quota exceeded");
  });

  it("ensures no log line contains raw image buffer or OCR-extracted text", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", email: "donor@vitamend.org" } });
    const infoSpy = vi.spyOn(logger, "info");
    const warnSpy = vi.spyOn(logger, "warn");
    const errorSpy = vi.spyOn(logger, "error");

    const secretText = "SuperSecretBatch42";
    vi.mocked(scanMedicineLabel).mockResolvedValueOnce({
      rawText: secretText,
      confidence: 90,
      extracted: {
        confidence: 90,
        medicineName: "TestMed",
        dosage: null,
        batchNumber: "B1",
        expiryDate: null,
        manufacturer: null,
        mrp: null,
        composition: [],
      },
    });

    const req = createMockRequest("http://localhost:3000/api/ocr");
    const res = await POST(req);
    expect(res.status).toBe(200);

    const allLogs = [
      ...infoSpy.mock.calls.map((c) => String(c[0])),
      ...warnSpy.mock.calls.map((c) => String(c[0])),
      ...errorSpy.mock.calls.map((c) => String(c[0])),
    ].join(" ");

    expect(allLogs).not.toContain(secretText);
    expect(allLogs).not.toContain("sample packaging bytes");

    infoSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });
});
