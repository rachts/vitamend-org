import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, connect, invFind, invCount } = vi.hoisted(() => ({
  auth: vi.fn(),
  connect: vi.fn(),
  invFind: vi.fn(),
  invCount: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/db", () => ({ default: connect }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ success: true, allowed: true, remaining: 100, reset: 0 }),
}));
vi.mock("@/models/Inventory", () => ({
  Inventory: {
    find: invFind,
    countDocuments: invCount,
  },
}));

import { GET } from "@/app/api/inventory/route";

describe("M-05 Inventory query filters and missing expiry handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  });

  it("pushes minExpiry filter into Mongo query with $gte and $exists", async () => {
    invFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    });
    invCount.mockResolvedValue(0);

    const minDateStr = "2026-12-01T00:00:00.000Z";
    const req = new Request(`http://localhost/api/inventory?minExpiry=${encodeURIComponent(minDateStr)}`);
    const res = await GET(req);
    expect(res.status).toBe(200);

    expect(invFind).toHaveBeenCalledWith(
      expect.objectContaining({
        expiryDate: {
          $gte: new Date(minDateStr),
          $exists: true,
        },
      })
    );
  });

  it("surfaces missing expiryDate with warning log and predictable null daysUntilExpiry", async () => {
    const consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const docs = [
      { _id: "inv-past", name: "Past Med", expiryDate: "2020-01-01" },
      { _id: "inv-future", name: "Future Med", expiryDate: "2030-01-01" },
      { _id: "inv-missing", name: "Missing Expiry Med" }, // missing expiryDate
    ];

    invFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue(docs),
          }),
        }),
      }),
    });
    invCount.mockResolvedValue(3);

    const req = new Request("http://localhost/api/inventory");
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.items).toHaveLength(3);

    const missingDoc = body.items.find((item: { _id: string }) => item._id === "inv-missing");
    expect(missingDoc.daysUntilExpiry).toBeNull();
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining("is missing expiryDate")
    );

    consoleWarnSpy.mockRestore();
  });
});
