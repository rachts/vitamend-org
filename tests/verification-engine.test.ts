import { beforeEach, describe, expect, it, vi } from "vitest";

const { generate, find, medFind, update, record, notify } = vi.hoisted(() => {
  process.env.GEMINI_API_KEY = "test-key";
  return { generate: vi.fn(), find: vi.fn(), medFind: vi.fn(), update: vi.fn(), record: vi.fn(), notify: vi.fn() };
});
vi.mock("@google/generative-ai", () => ({ GoogleGenerativeAI: vi.fn().mockImplementation(function() {
  return {
    getGenerativeModel: () => ({ generateContent: generate }),
  };
}) }));
vi.mock("@/models/Medicine", () => ({ Medicine: {
  findById: () => ({ select: find }),
  find: (...args: unknown[]) => {
    medFind(...args);
    return {
      select: () => ({
        lean: async () => [],
        limit: () => ({ lean: async () => [] }),
      }),
    };
  },
  updateOne: update,
} }));
vi.mock("@/models/VerificationLog", () => ({ VerificationLog: { create: record } }));
vi.mock("../lib/notifications", () => ({ notifyReviewers: notify }));
import { runVerificationPipeline, rollingLevenshteinDistance } from "../lib/ai-verification-engine";

const evidence = [{ data: "/9j/AA==", mimeType: "image/jpeg" }];
const response = (value: unknown) => ({ response: { text: () => JSON.stringify(value) } });

describe("donation analysis requires human review", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    find.mockResolvedValue({ _id: "123", name: "Donor name", status: "under_review", packagingEvidence: evidence });
  });

  it.each(["2030-01-01", "2020-01-01", undefined])("never approves or rejects even with expiry %s", async (expiryDate) => {
    generate.mockResolvedValueOnce(response({ name: "OCR name", expiryDate, confidence: 99 }))
      .mockResolvedValueOnce(response({ isTampered: false, tamperConfidence: 99, isRecalled: false, recallReason: null, aiReasoning: "Photo only" }));
    const result = await runVerificationPipeline("123");
    expect(result.success).toBe(true);
    expect(result.decision).toBe("under_review");
    const changes = update.mock.calls[0][1].$set;
    expect(changes.status).toBe("under_review");
    expect(changes.name).toBeUndefined();
    expect(changes.expiryDate).toBeUndefined();
    expect(changes.verificationResult.aiReasoning).toContain("Pharmacist inspection required");
    expect(changes.verificationResult.isExpired).toBe(expiryDate ? expiryDate === "2020-01-01" : undefined);
    expect(generate.mock.calls[0][0][1].inlineData).toEqual(evidence[0]);
  });

  it("does not overwrite a human-reviewed record", async () => {
    find.mockResolvedValue({ status: "approved", packagingEvidence: evidence });
    expect((await runVerificationPipeline("123")).success).toBe(false);
    expect(generate).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("limits failure updates to still-unreviewed records", async () => {
    generate.mockRejectedValueOnce(new Error("Unavailable"));
    expect((await runVerificationPipeline("123")).success).toBe(false);
    expect(update).toHaveBeenCalledWith({ _id: "123", status: { $in: ["pending", "under_review"] } }, { $set: { status: "under_review" } });
  });

  it("does not fail verification when reviewer notification fails", async () => {
    generate.mockResolvedValueOnce(response({ name: "OCR name", expiryDate: "2030-01-01", confidence: 99 }))
      .mockResolvedValueOnce(response({ isTampered: false, tamperConfidence: 99, isRecalled: false, recallReason: null, aiReasoning: "Photo only" }));
    notify.mockRejectedValueOnce(new Error("Resend email delivery failure"));

    const result = await runVerificationPipeline("123");
    expect(result.success).toBe(true);
    expect(result.decision).toBe("under_review");
    expect(notify).toHaveBeenCalledWith("123", "Donor name");
  });

  it("flags unreadable batch for manual review while preserving under_review invariant", async () => {
    // OCR result with missing batch number
    generate.mockResolvedValueOnce(response({ name: "Amoxicillin 500mg", batchNumber: "", expiryDate: "2030-01-01", confidence: 95 }))
      .mockResolvedValueOnce(response({ isTampered: false, tamperConfidence: 95, isRecalled: false, recallReason: null, aiReasoning: "No visual defects" }));

    const result = await runVerificationPipeline("123");
    expect(result.success).toBe(true);
    expect(result.decision).toBe("under_review");

    const changes = update.mock.calls[0][1].$set;
    expect(changes.status).toBe("under_review");
    expect(changes.verificationResult.aiReasoning).toContain("Batch number unreadable from packaging; manual verification required");
    expect(changes.verificationResult.isDuplicate).toBe(false);
  });
});

describe("rollingLevenshteinDistance algorithm", () => {
  it("computes accurate edit distances using two rolling rows", () => {
    expect(rollingLevenshteinDistance("", "")).toBe(0);
    expect(rollingLevenshteinDistance("amoxicillin", "amoxicillin")).toBe(0);
    expect(rollingLevenshteinDistance("amoxicillin", "amoxicilin")).toBe(1); // 1 deletion
    expect(rollingLevenshteinDistance("paracetamol", "paracetamoll")).toBe(1); // 1 insertion
    expect(rollingLevenshteinDistance("batch123", "batch124")).toBe(1); // 1 substitution
    expect(rollingLevenshteinDistance("abc", "xyz")).toBe(3);
    expect(rollingLevenshteinDistance("", "hello")).toBe(5);
    expect(rollingLevenshteinDistance("world", "")).toBe(5);
  });
});
