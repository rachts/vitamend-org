import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateMany: vi.fn(),
  connect: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ default: mocks.connect }));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    updateMany: mocks.updateMany,
  },
}));

import { GET, POST } from "@/app/api/cron/purge-evidence/route";

describe("M-16a Evidence Retention & Cron Purge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", "test-cron-secret-key-123");
  });

  it("rejects purge request without CRON_SECRET header with 401", async () => {
    const req = new Request("http://localhost/api/cron/purge-evidence", {
      headers: new Headers(),
    });
    const res = await GET(req);
    expect(res.status).toBe(401);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("rejects purge request with invalid CRON_SECRET with 401", async () => {
    const req = new Request("http://localhost/api/cron/purge-evidence", {
      headers: new Headers({ authorization: "Bearer wrong-secret" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("executes updateMany to purge packagingEvidence for expired evidence when CRON_SECRET is valid", async () => {
    mocks.updateMany.mockResolvedValue({ modifiedCount: 4 });
    const req = new Request("http://localhost/api/cron/purge-evidence", {
      headers: new Headers({ authorization: "Bearer test-cron-secret-key-123" }),
    });

    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.purgedCount).toBe(4);

    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        evidenceExpiresAt: expect.objectContaining({ $lt: expect.any(Date) }),
        packagingEvidence: expect.objectContaining({ $exists: true }),
      }),
      { $unset: { packagingEvidence: "" } }
    );
  });
});
