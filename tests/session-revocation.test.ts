import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  userFindById: vi.fn(),
  medFind: vi.fn(),
  medCount: vi.fn(),
  logFind: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({ default: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn(async () => ({ success: true, allowed: true })),
}));
vi.mock("@/models/User", () => ({
  User: {
    findById: mocks.userFindById,
  },
}));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    find: mocks.medFind,
    countDocuments: mocks.medCount,
  },
}));
vi.mock("@/models/VerificationLog", () => ({
  VerificationLog: {
    find: mocks.logFind,
  },
}));

import { requireRole } from "@/lib/authz";
import { GET as getAdminReview } from "@/app/api/admin/review/route";

describe("M-14 Session Revalidation and Revocation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.medFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    });
    mocks.medCount.mockResolvedValue(0);
    mocks.logFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      }),
    });
  });

  it("returns 403 when a user is demoted in DB but still presents an old admin token", async () => {
    // Session claims role: "admin", but DB record was demoted to "donor"
    mocks.auth.mockResolvedValue({
      user: { id: "user-1", email: "alice@vitamend.org", role: "admin", tokenVersion: 0 },
    });
    mocks.userFindById.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: "user-1",
          role: "donor", // Demoted in DB
          tokenVersion: 0,
        }),
      }),
    });

    const req = new Request("http://localhost/api/admin/review");
    const res = await getAdminReview(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toContain("Forbidden");
  });

  it("returns 401 when password reset increments tokenVersion in DB, invalidating old token", async () => {
    // Session holds tokenVersion: 0, but DB tokenVersion was incremented to 1 on password reset
    mocks.auth.mockResolvedValue({
      user: { id: "user-1", email: "admin@vitamend.org", role: "admin", tokenVersion: 0 },
    });
    mocks.userFindById.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: "user-1",
          role: "admin",
          tokenVersion: 1, // Bumped on password reset
        }),
      }),
    });

    const req = new Request("http://localhost/api/admin/review");
    const res = await getAdminReview(req);
    expect(res.status).toBe(401);
  });

  it("returns 200 when admin session presents matching tokenVersion and valid DB role", async () => {
    mocks.auth.mockResolvedValue({
      user: { id: "admin-1", email: "admin@vitamend.org", role: "admin", tokenVersion: 2 },
    });
    mocks.userFindById.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: "admin-1",
          role: "admin",
          tokenVersion: 2,
        }),
      }),
    });

    const req = new Request("http://localhost/api/admin/review");
    const res = await getAdminReview(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.medicines).toEqual([]);
  });

  it("requireRole directly verifies role matching and rejects missing roles", async () => {
    mocks.auth.mockResolvedValue({
      user: { id: "vol-1", role: "volunteer", tokenVersion: 0 },
    });
    mocks.userFindById.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: "vol-1",
          role: "volunteer",
          tokenVersion: 0,
        }),
      }),
    });

    // Asking for admin only -> 403
    const adminCheck = await requireRole("admin");
    expect(adminCheck.ok).toBe(false);
    if (!adminCheck.ok) {
      expect(adminCheck.status).toBe(403);
    }

    // Asking for admin or volunteer -> ok
    const volCheck = await requireRole("admin", "volunteer");
    expect(volCheck.ok).toBe(true);
  });
});
