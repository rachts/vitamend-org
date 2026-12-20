import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  connect: vi.fn(),
  rateLimit: vi.fn(),
  userFindById: vi.fn(),
  medicineFind: vi.fn(),
  medicineCount: vi.fn(),
  medicineFindById: vi.fn(),
  medicineFindOne: vi.fn(),
  medicineCreate: vi.fn(),
  medicineAggregate: vi.fn(),
  inventoryFind: vi.fn(),
  inventoryCount: vi.fn(),
  inventoryCreate: vi.fn(),
  distributionFind: vi.fn(),
  distributionCount: vi.fn(),
  distributionAggregate: vi.fn(),
  clinicFind: vi.fn(),
  clinicCreate: vi.fn(),
  logFind: vi.fn(),
  logAggregate: vi.fn(),
  startSession: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({
  default: mocks.connect,
  connectMongoose: mocks.connect,
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.rateLimit,
}));
vi.mock("@/lib/ai-verification-engine", () => ({
  runVerificationPipeline: vi.fn(),
}));
vi.mock("@/lib/notifications", () => ({
  sendNotification: vi.fn(),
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
    find: mocks.medicineFind,
    countDocuments: mocks.medicineCount,
    findById: (id: string) => ({
      select: () => ({
        lean: async () => mocks.medicineFindById(id),
      }),
      session: vi.fn(),
    }),
    findOne: (query: unknown) => ({
      lean: async () => mocks.medicineFindOne(query),
    }),
    create: mocks.medicineCreate,
    aggregate: mocks.medicineAggregate,
  },
}));
vi.mock("@/models/Inventory", () => ({
  Inventory: {
    find: mocks.inventoryFind,
    countDocuments: mocks.inventoryCount,
    create: mocks.inventoryCreate,
    aggregate: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock("@/models/Distribution", () => ({
  DistributionStatus: ["pending", "in_transit", "delivered", "cancelled"],
  DistributionRecipient: ["hospital", "ngo", "community_center", "beneficiary"],
  Distribution: {
    find: mocks.distributionFind,
    countDocuments: mocks.distributionCount,
    aggregate: mocks.distributionAggregate,
  },
}));
vi.mock("@/models/VerificationLog", () => ({
  VerificationLog: {
    find: mocks.logFind,
    aggregate: mocks.logAggregate,
  },
}));
vi.mock("@/models/AILearningDataset", () => ({
  AILearningDataset: { create: vi.fn() },
}));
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
    isValidObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v),
    default: {
      ...actual.default,
      isObjectIdOrHexString: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v),
      startSession: mocks.startSession,
    },
  };
});

import { POST as postDonations } from "@/app/api/donations/route";
import { GET as getDonationById } from "@/app/api/donations/[id]/route";
import { GET as getAdminReview, POST as postAdminReview } from "@/app/api/admin/review/route";
import { GET as getDistribution, POST as postDistribution, PATCH as patchDistribution } from "@/app/api/distribution/route";
import { POST as postInventory } from "@/app/api/inventory/route";
import { GET as getInventoryAlerts } from "@/app/api/inventory/alerts/route";
import { GET as getAnalytics } from "@/app/api/analytics/route";
import { GET as getClinicRequests, POST as postClinicRequest } from "@/app/api/clinics/request/route";

const VALID_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";

describe("Part B: Auth and RBAC Integration Across Endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateLimit.mockResolvedValue({ success: true, allowed: true, remaining: 50, reset: 0 });
    mocks.connect.mockResolvedValue(undefined);
    mocks.medicineAggregate.mockResolvedValue([]);
    mocks.distributionAggregate.mockResolvedValue([]);
    mocks.logAggregate.mockResolvedValue([]);
    mocks.inventoryCount.mockResolvedValue(0);
    mocks.clinicFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              {
                _id: VALID_ID,
                clinicName: "Seva Charitable Dispensary",
                city: "Kolkata",
                medicineNeeded: "Metformin 500mg",
                quantityNeeded: 100,
                urgency: "HIGH",
                status: "pending",
              },
            ]),
          }),
        }),
      }),
    });
    mocks.inventoryFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      }),
    });
  });

  // Acceptance claim: Unauthenticated donation mutations and cross-donor single-item reads are rejected; only admins receive raw packaging evidence on GET /api/donations/[id].
  // Trigger -> Process -> Observable result: Unauth POST returns 401 before DB access; wrong-owner GET returns 404; admin GET includes packagingEvidence while donor GET omits it.
  // Lane: integration
  // Dependencies: Real /api/donations & /api/donations/[id] handlers, mocked auth/Medicine model.
  it("enforces authentication on POST /api/donations and owner/admin scoping on GET /api/donations/[id]", async () => {
    mocks.auth.mockResolvedValue(null);
    const unauthPost = await postDonations(
      new NextRequest("http://localhost/api/donations", {
        method: "POST",
        body: JSON.stringify({ medicineName: "Paracetamol", quantity: 10, expiryDate: "12/2030" }),
      })
    );
    expect(unauthPost.status).toBe(401);
    expect(mocks.connect).not.toHaveBeenCalled();

    const unauthGet = await getDonationById(new Request(`http://localhost/api/donations/${VALID_ID}`), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(unauthGet.status).toBe(401);

    // Donor querying another donor's donation receives 404 (query filters by donorId)
    mocks.auth.mockResolvedValue({ user: { id: "donor-2", role: "donor" } });
    mocks.medicineFindOne.mockResolvedValue(null);
    const foreignGet = await getDonationById(new Request(`http://localhost/api/donations/${VALID_ID}`), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(foreignGet.status).toBe(404);
    expect(mocks.medicineFindOne).toHaveBeenCalledWith({ _id: VALID_ID, donorId: "donor-2" });

    // Owner GET omits packagingEvidence; Admin GET includes it
    mocks.medicineFindOne.mockResolvedValue({
      _id: VALID_ID,
      donorId: "donor-2",
      status: "under_review",
      verificationResult: { confidence: 90 },
      packagingEvidence: [{ data: "secret-b64", mimeType: "image/jpeg" }],
    });
    const ownerRes = await getDonationById(new Request(`http://localhost/api/donations/${VALID_ID}`), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(ownerRes.status).toBe(200);
    const ownerJson = await ownerRes.json();
    expect(ownerJson.packagingEvidence).toBeUndefined();

    mocks.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
    mocks.medicineFindById.mockResolvedValue({
      _id: VALID_ID,
      status: "under_review",
      verificationResult: { confidence: 90 },
      packagingEvidence: [{ data: "img-b64", mimeType: "image/jpeg" }],
    });
    const adminRes = await getDonationById(new Request(`http://localhost/api/donations/${VALID_ID}`), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(adminRes.status).toBe(200);
    const adminJson = await adminRes.json();
    expect(adminJson.packagingEvidence).toHaveLength(1);
  });

  // Acceptance claim: Review/approval endpoints (/api/admin/review GET/POST) strictly reject anonymous users (401) and non-admin roles (donor, recipient, volunteer -> 403).
  // Trigger -> Process -> Observable result: Each forbidden caller hits real requireRole('admin') guard -> 401/403 before DB or transaction runs.
  // Lane: integration
  // Dependencies: Real /api/admin/review route + lib/authz, mocked auth/User/DB.
  it("rejects unauthenticated and non-admin callers on GET and POST /api/admin/review", async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await getAdminReview(new Request("http://localhost/api/admin/review"))).status).toBe(401);
    expect(
      (
        await postAdminReview(
          new Request("http://localhost/api/admin/review", {
            method: "POST",
            body: JSON.stringify({ medicineId: VALID_ID, decision: "approved" }),
          })
        )
      ).status
    ).toBe(401);

    for (const role of ["donor", "recipient", "volunteer"] as const) {
      mocks.auth.mockResolvedValue({ user: { id: `${role}-1`, role, tokenVersion: 0 } });
      mocks.userFindById.mockResolvedValue({ role, tokenVersion: 0 });

      expect((await getAdminReview(new Request("http://localhost/api/admin/review"))).status).toBe(403);
      expect(
        (
          await postAdminReview(
            new Request("http://localhost/api/admin/review", {
              method: "POST",
              body: JSON.stringify({ medicineId: VALID_ID, decision: "approved" }),
            })
          )
        ).status
      ).toBe(403);
    }
    expect(mocks.startSession).not.toHaveBeenCalled();
  });

  // Acceptance claim: Distribution allocation/listing (/api/distribution GET/POST/PATCH) rejects anonymous (401) and non-admin (donor, recipient, volunteer -> 403) callers.
  // Trigger -> Process -> Observable result: Caller session verified via real requireRole('admin') before DB operations.
  // Lane: integration
  // Dependencies: Real /api/distribution route + lib/authz.
  it("rejects unauthenticated and non-admin callers on GET, POST, and PATCH /api/distribution", async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await getDistribution(new Request("http://localhost/api/distribution"))).status).toBe(401);
    expect((await postDistribution(new Request("http://localhost/api/distribution", { method: "POST", body: "{}" }))).status).toBe(401);
    expect((await patchDistribution(new Request("http://localhost/api/distribution", { method: "PATCH", body: "{}" }))).status).toBe(401);

    for (const role of ["donor", "recipient", "volunteer"] as const) {
      mocks.auth.mockResolvedValue({ user: { id: `${role}-1`, role, tokenVersion: 0 } });
      mocks.userFindById.mockResolvedValue({ role, tokenVersion: 0 });
      expect((await getDistribution(new Request("http://localhost/api/distribution"))).status).toBe(403);
      expect((await postDistribution(new Request("http://localhost/api/distribution", { method: "POST", body: "{}" }))).status).toBe(403);
      expect((await patchDistribution(new Request("http://localhost/api/distribution", { method: "PATCH", body: "{}" }))).status).toBe(403);
    }
  });

  // Acceptance claim: Admin inventory mutations (POST /api/inventory), expiry alerts (/api/inventory/alerts), and analytics (/api/analytics) enforce strict role boundaries.
  // Trigger -> Process -> Observable result: Anonymous, donor, and recipient fail with 401/403; volunteers are blocked from POST /api/inventory (403) and permitted read-only /api/inventory/alerts & /api/analytics (200).
  // Lane: integration
  // Dependencies: Real route handlers, mocked auth/models.
  it("enforces RBAC on POST /api/inventory, GET /api/inventory/alerts, and GET /api/analytics", async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await postInventory(new Request("http://localhost/api/inventory", { method: "POST", body: "{}" }))).status).toBe(401);
    expect((await getInventoryAlerts(new Request("http://localhost/api/inventory/alerts"))).status).toBe(401);
    expect((await getAnalytics(new Request("http://localhost/api/analytics"))).status).toBe(403);

    for (const role of ["donor", "recipient"] as const) {
      mocks.auth.mockResolvedValue({ user: { id: `${role}-1`, role, tokenVersion: 0 } });
      mocks.userFindById.mockResolvedValue({ role, tokenVersion: 0 });
      expect((await postInventory(new Request("http://localhost/api/inventory", { method: "POST", body: "{}" }))).status).toBe(403);
      expect((await getInventoryAlerts(new Request("http://localhost/api/inventory/alerts"))).status).toBe(403);
      expect((await getAnalytics(new Request("http://localhost/api/analytics"))).status).toBe(403);
    }

    mocks.auth.mockResolvedValue({ user: { id: "vol-1", role: "volunteer", tokenVersion: 0 } });
    mocks.userFindById.mockResolvedValue({ role: "volunteer", tokenVersion: 0 });
    expect((await postInventory(new Request("http://localhost/api/inventory", { method: "POST", body: "{}" }))).status).toBe(403);
    expect((await getInventoryAlerts(new Request("http://localhost/api/inventory/alerts"))).status).toBe(200);
    expect((await getAnalytics(new Request("http://localhost/api/analytics"))).status).toBe(200);
  });

  // Acceptance claim: Revoked session tokens (tokenVersion mismatch) fail admin RBAC checks even when session cookie still says role="admin".
  // Trigger -> Process -> Observable result: User DB record has tokenVersion: 2 while JWT claims tokenVersion: 0 -> requireRole rejects with 401.
  // Lane: integration
  // Dependencies: Real /api/admin/review + lib/authz, mocked User lookup.
  it("rejects revoked admin tokens (tokenVersion mismatch) with 401 on admin endpoints", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin", tokenVersion: 0 } });
    mocks.userFindById.mockResolvedValue({ role: "admin", tokenVersion: 2 });

    const res = await getAdminReview(new Request("http://localhost/api/admin/review"));
    expect(res.status).toBe(401);
  });

  // Acceptance claim: [GAP DOCUMENTED] Dispensary/clinic portal endpoint (/api/clinics/request) permits unauthenticated submissions while GET strips private contact fields (email, licenseNo, contactPerson).
  // Trigger -> Process -> Observable result: Anonymous POST creates pending request (200) unless rate-limited (429); GET projects only non-PII queue fields.
  // Lane: integration
  // Dependencies: Real /api/clinics/request route, mocked ClinicRequest model and rateLimit.
  it("documents public access on POST /api/clinics/request and non-PII select projection on GET", async () => {
    mocks.auth.mockResolvedValue(null);
    mocks.clinicCreate.mockResolvedValue({ _id: { toString: () => VALID_ID } });

    const postRes = await postClinicRequest(
      new NextRequest("http://localhost/api/clinics/request", {
        method: "POST",
        body: JSON.stringify({
          clinicName: "Seva Charitable Dispensary",
          licenseNo: "WB-DISP-101",
          contactPerson: "Dr. Sen",
          email: "seva@example.org",
          medicineNeeded: "Metformin 500mg",
          quantityNeeded: 100,
          urgency: "CRITICAL",
          city: "Howrah",
        }),
      })
    );
    expect(postRes.status).toBe(200);

    mocks.rateLimit.mockResolvedValueOnce({ success: false });
    const limitedRes = await postClinicRequest(
      new NextRequest("http://localhost/api/clinics/request", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(limitedRes.status).toBe(429);

    const getRes = await getClinicRequests();
    expect(getRes.status).toBe(200);
    const selectArg =
      mocks.clinicFind.mock.results[0]?.value?.sort.mock.results[0]?.value?.limit.mock.results[0]?.value?.select.mock.calls[0]?.[0];
    expect(selectArg).toBe("clinicName city medicineNeeded quantityNeeded urgency status createdAt");
    expect(selectArg).not.toContain("email");
    expect(selectArg).not.toContain("licenseNo");
    expect(selectArg).not.toContain("contactPerson");
  });
});
