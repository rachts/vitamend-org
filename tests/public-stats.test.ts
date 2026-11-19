import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  medCount: vi.fn(),
  medAggregate: vi.fn(),
  distAggregate: vi.fn(),
  distDistinct: vi.fn(),
  userCount: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ default: mocks.connect }));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    aggregate: mocks.medAggregate,
    countDocuments: mocks.medCount,
  },
}));
vi.mock("@/models/Distribution", () => ({
  Distribution: {
    aggregate: mocks.distAggregate,
    distinct: mocks.distDistinct,
  },
}));
vi.mock("@/models/User", () => ({
  User: {
    countDocuments: mocks.userCount,
  },
}));

import { GET } from "@/app/api/stats/route";

describe("public stats API (/api/stats)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("filters out demo records from all public metrics", async () => {
    mocks.medAggregate.mockResolvedValue([{ total: 100 }]);
    mocks.medCount.mockResolvedValue(10);
    mocks.distAggregate.mockResolvedValue([{ total: 50 }]);
    mocks.userCount.mockResolvedValue(5);
    mocks.distDistinct.mockResolvedValue(["hosp-1"]);

    const response = await GET();
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);

    // Verify Medicine aggregate excludes isDemo
    expect(mocks.medAggregate).toHaveBeenCalledWith(
      expect.arrayContaining([{ $match: { isDemo: { $ne: true } } }])
    );

    // Verify countDocuments excludes isDemo
    expect(mocks.medCount).toHaveBeenCalledWith(
      expect.objectContaining({ isDemo: { $ne: true } })
    );

    // Verify Distribution aggregate excludes isDemo
    expect(mocks.distAggregate).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ $match: expect.objectContaining({ isDemo: { $ne: true } }) }),
      ])
    );

    // Verify User volunteer count excludes isDemo
    expect(mocks.userCount).toHaveBeenCalledWith(
      expect.objectContaining({ isDemo: { $ne: true } })
    );

    // Verify Distribution distinct excludes isDemo
    expect(mocks.distDistinct).toHaveBeenCalledWith(
      "recipientId",
      expect.objectContaining({ isDemo: { $ne: true } })
    );
  });
});
