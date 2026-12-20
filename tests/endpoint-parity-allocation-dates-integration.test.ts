import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  connect: vi.fn(),
  rateLimit: vi.fn(),
  userFindById: vi.fn(),
  medFindById: vi.fn(),
  medCreate: vi.fn(),
  invFindOne: vi.fn(),
  invFindOneAndUpdate: vi.fn(),
  invFindById: vi.fn(),
  invCreate: vi.fn(),
  logCreate: vi.fn(),
  learningCreate: vi.fn(),
  clinicFind: vi.fn(),
  clinicCreate: vi.fn(),
  distFindById: vi.fn(),
  distCreate: vi.fn(),
  distExists: vi.fn(),
  notify: vi.fn(),
  startSession: vi.fn(),
  withTransaction: vi.fn(),
  endSession: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({
  default: mocks.connect,
  connectMongoose: mocks.connect,
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/notifications", () => ({ sendNotification: mocks.notify }));
vi.mock("@/lib/ai-verification-engine", () => ({
  runVerificationPipeline: vi.fn().mockResolvedValue({ success: true, decision: "under_review" }),
}));
vi.mock("@/models/User", () => ({
  User: {
    findById: (id: string) => ({
      select: () => ({
        lean: async () => mocks.userFindById(id),
      }),
    }),
  },
}));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    create: mocks.medCreate,
    findById: (id: string) => ({
      session: () => mocks.medFindById(id),
    }),
  },
}));
vi.mock("@/models/Inventory", () => ({
  Inventory: {
    findOne: () => ({ session: mocks.invFindOne }),
    findOneAndUpdate: mocks.invFindOneAndUpdate,
    findById: (id: string) => ({ session: () => mocks.invFindById(id) }),
    create: mocks.invCreate,
  },
}));
vi.mock("@/models/Distribution", () => ({
  DistributionStatus: ["pending", "in_transit", "delivered", "cancelled"],
  DistributionRecipient: ["hospital", "ngo", "community_center", "beneficiary"],
  Distribution: {
    findById: (id: string) => ({ session: () => mocks.distFindById(id) }),
    create: mocks.distCreate,
    exists: () => ({ session: mocks.distExists }),
  },
}));
vi.mock("@/models/VerificationLog", () => ({ VerificationLog: { create: mocks.logCreate } }));
vi.mock("@/models/AILearningDataset", () => ({ AILearningDataset: { create: mocks.learningCreate } }));
vi.mock("@/models/ClinicRequest", () => ({
  ClinicRequest: {
    find: mocks.clinicFind,
    create: mocks.clinicCreate,
  },
}));
vi.mock("mongoose", async (importOriginal) => {
  const actual = await importOriginal<typeof import("mongoose")>();
  return {
    ...actual,
    default: {
      ...actual.default,
      isObjectIdOrHexString: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v),
      startSession: mocks.startSession,
    },
  };
});

import { POST as postDonations } from "@/app/api/donations/route";
import { POST as postAdminReview } from "@/app/api/admin/review/route";
import { POST as postInventory } from "@/app/api/inventory/route";
import { POST as postDistribution } from "@/app/api/distribution/route";
import { GET as getClinicRequests } from "@/app/api/clinics/request/route";
import { validateMedicineDetails } from "@/lib/validator";
import { parseDonationExpiry } from "@/lib/donation-contract";
import { isUnexpiredDate } from "@/lib/stock-lifecycle";

const ID_A = "aaaaaaaaaaaaaaaaaaaaaaaa";
const ID_INV = "bbbbbbbbbbbbbbbbbbbbbbbb";

describe("Part B: Route Parity, Allocation Transactions & Date Format Gaps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connect.mockResolvedValue(undefined);
    mocks.rateLimit.mockResolvedValue({ success: true, allowed: true, remaining: 50, reset: 0 });
    mocks.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin", tokenVersion: 0 } });
    mocks.userFindById.mockResolvedValue({ role: "admin", tokenVersion: 0 });
    mocks.startSession.mockResolvedValue({
      withTransaction: mocks.withTransaction,
      endSession: mocks.endSession,
    });
    mocks.withTransaction.mockImplementation(async (fn: () => Promise<void>) => fn());
    mocks.invFindOne.mockResolvedValue(null);
    mocks.invCreate.mockResolvedValue([{ _id: ID_INV }]);
    mocks.medCreate.mockResolvedValue({ _id: { toString: () => ID_A } });
    mocks.logCreate.mockResolvedValue([]);
    mocks.learningCreate.mockResolvedValue([]);
    mocks.distExists.mockResolvedValue(null);
    mocks.notify.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Acceptance claim: [BUG/GAP DOCUMENTED] Route parity mismatch across create/approve endpoints: POST /api/donations enforces 60-day minimum shelf life, whereas POST /api/inventory and POST /api/admin/review accept stock expiring in <60 days and bypass dosage/batch/manufacturer/duplicate parity.
  // Trigger -> Process -> Observable result: At fixed date 2026-06-01, expiry "2026-06-15" (14 days out) is rejected by POST /api/donations (400) yet succeeds on POST /api/inventory (201, even omitting dosage/batchNumber/manufacturer) and POST /api/admin/review (200).
  // Lane: integration
  // Dependencies: Real POST /api/donations, POST /api/inventory, POST /api/admin/review handlers, mocked DB models.
  it("[GAP DOCUMENTED] exposes 60-day and required-field parity bypasses in POST /api/inventory and POST /api/admin/review vs POST /api/donations", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-01T00:00:00.000Z"));
    const shortExpiryIso = "2026-06-15T00:00:00.000Z"; // 14 days remaining (< 60 days)

    // 1. /api/donations strictly rejects 14-day remaining shelf life (400)
    const donationRes = await postDonations(
      new NextRequest("http://localhost/api/donations", {
        method: "POST",
        body: JSON.stringify({ medicineName: "Amoxicillin", quantity: 10, expiryDate: shortExpiryIso }),
      })
    );
    expect(donationRes.status).toBe(400);

    // 2. BYPASS: /api/inventory accepts 14-day expiry AND omits dosage/batchNumber/manufacturer (201 Created)
    const directInvRes = await postInventory(
      new Request("http://localhost/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Amoxicillin", quantity: 10, expiryDate: shortExpiryIso }),
      })
    );
    expect(directInvRes.status).toBe(201);

    // 3. BYPASS: /api/admin/review approves 14-day remaining expiry because validateApproval checks expiry > now (0 days), not >= 60 days
    const shortMed = {
      _id: ID_A,
      name: "Amoxicillin",
      dosage: "500mg",
      batchNumber: "B-1",
      manufacturer: "Maker",
      quantity: 10,
      expiryDate: new Date(shortExpiryIso),
      status: "under_review",
      donorId: "donor-1",
      save: vi.fn(),
      toObject: function () {
        return {
          name: this.name,
          dosage: this.dosage,
          batchNumber: this.batchNumber,
          manufacturer: this.manufacturer,
          quantity: this.quantity,
          expiryDate: this.expiryDate,
        };
      },
    };
    mocks.medFindById.mockResolvedValue(shortMed);

    const reviewRes = await postAdminReview(
      new Request("http://localhost/api/admin/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ medicineId: ID_A, decision: "approved" }),
      })
    );
    expect(reviewRes.status).toBe(200);
    expect(mocks.invCreate).toHaveBeenCalledTimes(2);
  });

  // Acceptance claim: [BUG/GAP DOCUMENTED] Duplicate batch packs can both be inserted via POST /api/inventory directly without duplicate checks.
  // Trigger -> Process -> Observable result: Two identical POST /api/inventory calls sharing exact name + batchNumber both succeed with 201.
  // Lane: integration
  // Dependencies: Real POST /api/inventory handler.
  it("[GAP DOCUMENTED] allows duplicate batch insertion via POST /api/inventory without duplicate detection", async () => {
    const body = JSON.stringify({
      name: "Metformin 500mg",
      batchNumber: "DUP-BATCH-99",
      quantity: 5,
      expiryDate: "2030-12-31T00:00:00.000Z",
    });

    const first = await postInventory(
      new Request("http://localhost/api/inventory", { method: "POST", body, headers: { "Content-Type": "application/json" } })
    );
    const second = await postInventory(
      new Request("http://localhost/api/inventory", { method: "POST", body, headers: { "Content-Type": "application/json" } })
    );
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
  });

  // Acceptance claim: Allocation double-spend protection uses an atomic conditional decrement inside a MongoDB transaction; competing/expired/failing allocations never oversell or commit partial state.
  // Trigger -> Process -> Observable result: First POST /api/distribution allocating full qty=5 succeeds (201, status="reserved"); second POST allocating same pack sees null from findOneAndUpdate and returns 409; transaction error aborts without returning 201 and always closes session.
  // Lane: integration
  // Dependencies: Real POST /api/distribution handler, mocked Mongoose session/Inventory/Distribution.
  it("prevents allocation double-spend inside transaction and blocks expired inventory", async () => {
    const allocPayload = {
      inventoryId: ID_INV,
      recipientType: "ngo",
      recipientName: "Seva Charitable Dispensary",
      quantity: 5,
    };

    // First allocation consumes remaining quantity -> status flips to "reserved"
    const invDoc = { _id: ID_INV, quantity: 0, status: "available", save: vi.fn() };
    mocks.invFindOneAndUpdate.mockResolvedValueOnce(invDoc);
    mocks.distCreate.mockResolvedValueOnce([{ _id: "dist-1", status: "pending", quantity: 5 }]);

    const firstAlloc = await postDistribution(
      new Request("http://localhost/api/distribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(allocPayload),
      })
    );
    expect(firstAlloc.status).toBe(201);
    expect(invDoc.status).toBe("reserved");
    expect(mocks.invFindOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: ID_INV,
        status: { $in: ["available", "reserved"] },
        quantity: { $gte: 5 },
        expiryDate: { $gt: expect.any(Date) },
      }),
      { $inc: { quantity: -5 } },
      expect.objectContaining({ new: true, session: expect.any(Object) })
    );

    // Second allocation on same exhausted or expired pack returns null from conditional update -> 409 Conflict
    mocks.invFindOneAndUpdate.mockResolvedValueOnce(null);
    const secondAlloc = await postDistribution(
      new Request("http://localhost/api/distribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(allocPayload),
      })
    );
    expect(secondAlloc.status).toBe(409);
    expect(mocks.distCreate).toHaveBeenCalledTimes(1);

    // Transaction exception inside Distribution.create surfaces error and closes dbSession
    mocks.invFindOneAndUpdate.mockResolvedValueOnce({ _id: ID_INV, quantity: 0, status: "available", save: vi.fn() });
    mocks.distCreate.mockRejectedValueOnce(new Error("WriteConflict"));
    const txFail = await postDistribution(
      new Request("http://localhost/api/distribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(allocPayload),
      })
    );
    expect(txFail.status).toBe(500);
    expect(mocks.endSession).toHaveBeenCalledTimes(3);
  });

  // Acceptance claim: [GAP DOCUMENTED] Shortage queue endpoint (GET /api/clinics/request) sorts strictly by recency (createdAt: -1) rather than urgency (CRITICAL before LOW).
  // Trigger -> Process -> Observable result: Query inspects sort({ createdAt: -1 }) and returns rows in DB order rather than urgency rank.
  // Lane: integration
  // Dependencies: Real GET /api/clinics/request handler, mocked ClinicRequest model.
  it("[GAP DOCUMENTED] verifies GET /api/clinics/request sorts by createdAt desc rather than urgency priority", async () => {
    const sortSpy = vi.fn().mockReturnValue({
      limit: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { _id: "r1", clinicName: "Newer Low Request", urgency: "LOW" },
            { _id: "r2", clinicName: "Older Critical Request", urgency: "CRITICAL" },
          ]),
        }),
      }),
    });
    mocks.clinicFind.mockReturnValue({ sort: sortSpy });

    const res = await getClinicRequests();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(sortSpy).toHaveBeenCalledWith({ createdAt: -1 });
    expect(json.requests[0].urgency).toBe("LOW");
  });

  // Acceptance claim: [GAP DOCUMENTED] Date-format parity gap across OCR validator vs donation contract vs admin/inventory routes ("SEP. 2026" / "DEC 2030" vs "MM/YYYY" vs strict ISO YYYY-MM-DD).
  // Trigger -> Process -> Observable result: OCR validator parses "SEP. 2026" and "DEC 2030", whereas donation contract accepts "12/2030" & ISO but returns null/400 on "SEP. 2026"/"DEC 2030"/"31/12/2030"/"2030-12", and admin review / inventory reject even "12/2030".
  // Lane: integration
  // Dependencies: Real validateMedicineDetails, parseDonationExpiry, isUnexpiredDate, POST /api/donations, POST /api/inventory.
  it("[GAP DOCUMENTED] documents expiry date-format mismatches across OCR validator, donation contract, and inventory/review endpoints", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-01T00:00:00.000Z"));

    const ocrFormats = ["SEP. 2026", "DEC 2030", "12/2030", "31/12/2030", "2030-12", "12/30"];
    for (const fmt of ocrFormats) {
      const validation = validateMedicineDetails({
        medicineName: "Amoxicillin 500mg",
        dosage: "500mg",
        batchNumber: "B1",
        expiryDate: fmt,
        manufacturer: "Maker",
        mrp: null,
      });
      expect(validation.expiryValid).toBe(true);
    }

    // Donation contract accepts ONLY MM/YYYY or ISO YYYY-MM-DD — rejects "SEP. 2026" and "DEC 2030" even though OCR accepts them!
    expect(parseDonationExpiry("12/2030")).not.toBeNull();
    expect(parseDonationExpiry("2030-12-31")).not.toBeNull();
    expect(parseDonationExpiry("SEP. 2026")).toBeNull();
    expect(parseDonationExpiry("DEC 2030")).toBeNull();
    expect(parseDonationExpiry("31/12/2030")).toBeNull();
    expect(parseDonationExpiry("2030-12")).toBeNull();
    expect(parseDonationExpiry("12/30")).toBeNull();

    const monthNameDonation = await postDonations(
      new NextRequest("http://localhost/api/donations", {
        method: "POST",
        body: JSON.stringify({ medicineName: "Amoxicillin", quantity: 5, expiryDate: "DEC 2030" }),
      })
    );
    expect(monthNameDonation.status).toBe(400);

    // Admin review / inventory isUnexpiredDate rejects BOTH "DEC 2030" AND "12/2030" (accepting ISO YYYY-MM-DD only)
    expect(isUnexpiredDate("12/2030", Date.now())).toBe(false);
    expect(isUnexpiredDate("DEC 2030", Date.now())).toBe(false);
    expect(isUnexpiredDate("2030-12-31", Date.now())).toBe(true);

    const mmYyyyInv = await postInventory(
      new Request("http://localhost/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Amoxicillin", quantity: 5, expiryDate: "12/2030" }),
      })
    );
    expect(mmYyyyInv.status).toBe(400);
  });
});
