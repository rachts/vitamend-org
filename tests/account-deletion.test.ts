import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  userFindById: vi.fn(),
  medUpdateMany: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({ default: vi.fn() }));
vi.mock("@/models/User", () => ({
  User: {
    findById: mocks.userFindById,
  },
}));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    updateMany: mocks.medUpdateMany,
  },
}));

import { POST } from "@/app/api/account/delete/route";

describe("M-16b Account Deletion & Anonymization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unauthenticated request to delete account with 401", async () => {
    mocks.auth.mockResolvedValue(null);
    const req = new Request("http://localhost/api/account/delete", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(mocks.medUpdateMany).not.toHaveBeenCalled();
  });

  it("returns 404 when user document is not found", async () => {
    mocks.auth.mockResolvedValue({
      user: { id: "ghost-user", email: "ghost@vitamend.org" },
    });
    mocks.userFindById.mockResolvedValue(null);
    mocks.medUpdateMany.mockResolvedValue({ modifiedCount: 0 });

    const req = new Request("http://localhost/api/account/delete", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(404);
  });

  it("anonymizes donations and soft-deletes user while bumping tokenVersion", async () => {
    const userId = "donor-user-777";
    mocks.auth.mockResolvedValue({
      user: { id: userId, email: "donor777@vitamend.org", role: "donor" },
    });

    const mockUserDoc = {
      _id: userId,
      name: "Original Donor",
      email: "donor777@vitamend.org",
      phone: "9876543210",
      address: "123 Street",
      tokenVersion: 2,
      save: vi.fn().mockResolvedValue(true),
    };

    mocks.userFindById.mockResolvedValue(mockUserDoc);
    mocks.medUpdateMany.mockResolvedValue({ modifiedCount: 3 });

    const req = new Request("http://localhost/api/account/delete", { method: "POST" });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);

    // 1. Verify donations were anonymized while preserving donorId
    expect(mocks.medUpdateMany).toHaveBeenCalledWith(
      { donorId: userId },
      { $set: { donorName: "Deleted", donorEmail: null, donorPhone: null } }
    );

    // 2. Verify user document was soft-deleted, credentials scrubbed, and tokenVersion bumped
    expect(mockUserDoc.name).toBe("Deleted User");
    expect(mockUserDoc.email).toContain("deleted_");
    expect(mockUserDoc.tokenVersion).toBe(3);
    expect(mockUserDoc.phone).toBeUndefined();
    expect(mockUserDoc.address).toBeUndefined();
    expect(mockUserDoc.save).toHaveBeenCalled();
  });
});
