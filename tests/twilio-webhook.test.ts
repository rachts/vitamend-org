import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connectMongoose: vi.fn(),
  medCreate: vi.fn(),
  medFindById: vi.fn(),
  medFindByIdAndDelete: vi.fn(),
  medUpdateOne: vi.fn(),
  runPipeline: vi.fn(),
  rateLimit: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ connectMongoose: mocks.connectMongoose }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/ai-verification-engine", () => ({ runVerificationPipeline: mocks.runPipeline }));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    create: mocks.medCreate,
    findById: mocks.medFindById,
    findByIdAndDelete: mocks.medFindByIdAndDelete,
    updateOne: mocks.medUpdateOne,
  },
}));

import { POST, getPublicUrl, validTwilioSignature } from "@/app/api/webhooks/twilio/route";
import crypto from "crypto";

function makeTwilioRequest(fields: Record<string, string>): Request {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) {
    body.append(k, v);
  }
  return new Request("https://vitamend.in/api/webhooks/twilio", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
}

describe("Twilio webhook orphan record prevention", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connectMongoose.mockResolvedValue(undefined);
    mocks.rateLimit.mockResolvedValue({ allowed: true });
  });

  it("returns welcome prompt when no media is attached without creating records", async () => {
    const req = makeTwilioRequest({ NumMedia: "0" });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Welcome to VitaMend");
    expect(mocks.medCreate).not.toHaveBeenCalled();
  });

  it("rejects non-whitelisted media hosts without creating records", async () => {
    const req = makeTwilioRequest({
      NumMedia: "1",
      MediaUrl0: "https://evil.attacker.com/payload.jpg",
      MediaContentType0: "image/jpeg",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Sorry, I can only process images");
    expect(mocks.medCreate).not.toHaveBeenCalled();
  });

  it("deletes temporary medicine record when verification pipeline fails", async () => {
    const dummyId = "507f1f77bcf86cd799439011";
    mocks.medCreate.mockImplementation(async (data: { expiryDate: Date }) => {
      // Safety invariant: expiryDate must NEVER be new Date() (instantly expired)
      const diffMs = data.expiryDate.getTime() - Date.now();
      expect(diffMs).toBeGreaterThan(30 * 86_400_000);
      return { _id: dummyId, ...data };
    });

    mocks.runPipeline.mockResolvedValue({ success: false, error: "Blurry image" });
    mocks.medFindByIdAndDelete.mockResolvedValue({});

    // Mock global fetch for twilio image download
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => "100" },
      arrayBuffer: async () => new ArrayBuffer(100),
    }) as unknown as typeof fetch;

    try {
      const req = makeTwilioRequest({
        NumMedia: "1",
        MediaUrl0: "https://api.twilio.com/2010-04-01/Accounts/AC123/Messages/MM123/Media/ME123",
        MediaContentType0: "image/jpeg",
      });
      const res = await POST(req);
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toContain("encountered an error processing your image");
      expect(mocks.medCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          donorId: "whatsapp_donor",
        })
      );
      // Orphan record is deleted on failure
      expect(mocks.medFindByIdAndDelete).toHaveBeenCalledWith(dummyId);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("updates medicine record with extracted metadata when pipeline succeeds", async () => {
    const dummyId = "507f1f77bcf86cd799439022";
    mocks.medCreate.mockResolvedValue({ _id: dummyId });
    mocks.runPipeline.mockResolvedValue({ success: true });
    mocks.medFindById.mockResolvedValue({
      _id: dummyId,
      name: "Paracetamol 500mg",
      verificationResult: {
        extractedData: {
          name: "Paracetamol 500mg",
          expiryDate: "12/2027",
        },
      },
    });

    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => "100" },
      arrayBuffer: async () => new ArrayBuffer(100),
    }) as unknown as typeof fetch;

    try {
      const req = makeTwilioRequest({
        NumMedia: "1",
        MediaUrl0: "https://api.twilio.com/2010-04-01/Accounts/AC123/Messages/MM123/Media/ME123",
        MediaContentType0: "image/jpeg",
      });
      const res = await POST(req);
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toContain("Medicine Under Review");
      expect(text).toContain("Paracetamol 500mg");
      expect(mocks.medFindByIdAndDelete).not.toHaveBeenCalled();
      expect(mocks.medUpdateOne).toHaveBeenCalledWith(
        { _id: dummyId },
        expect.objectContaining({
          $set: expect.objectContaining({
            name: "Paracetamol 500mg",
          }),
        })
      );
    } finally {
      global.fetch = originalFetch;
    }
  });
});

describe("Twilio signature validation and public host reconstruction", () => {
  it("reconstructs the public URL from x-forwarded headers behind reverse proxies", () => {
    const req = new Request("http://10.0.0.1:3000/api/webhooks/twilio?foo=bar", {
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "vitamend.in",
      },
    });
    expect(getPublicUrl(req)).toBe("https://vitamend.in/api/webhooks/twilio?foo=bar");
  });

  it("verifies Twilio signature using the reconstructed public URL", () => {
    const token = "mock_twilio_secret_token_12345";
    process.env.TWILIO_AUTH_TOKEN = token;

    try {
      const publicUrl = "https://vitamend.in/api/webhooks/twilio";
      const fields: Record<string, string> = {
        AccountSid: "AC123",
        Body: "Hello",
        From: "+1234567890",
      };

      // Construct expected signature with reconstructed public URL
      const data = Object.keys(fields).sort().reduce((acc, k) => acc + k + fields[k], publicUrl);
      const signature = crypto.createHmac("sha1", token).update(data).digest("base64");

      // Incoming request from Vercel internal host
      const req = new Request("http://127.0.0.1:3000/api/webhooks/twilio", {
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": "vitamend.in",
          "x-twilio-signature": signature,
        },
      });

      expect(validTwilioSignature(req, fields)).toBe(true);

      // Wrong signature fails
      const badReq = new Request("http://127.0.0.1:3000/api/webhooks/twilio", {
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": "vitamend.in",
          "x-twilio-signature": Buffer.from("wrong-signature").toString("base64"),
        },
      });
      expect(validTwilioSignature(badReq, fields)).toBe(false);
    } finally {
      delete process.env.TWILIO_AUTH_TOKEN;
    }
  });
});
