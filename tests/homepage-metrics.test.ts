import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  medCount: vi.fn(),
  userCount: vi.fn(),
  distCount: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ default: mocks.connect }));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    countDocuments: mocks.medCount,
  },
}));
vi.mock("@/models/User", () => ({
  User: {
    countDocuments: mocks.userCount,
  },
}));
vi.mock("@/models/Distribution", () => ({
  Distribution: {
    countDocuments: mocks.distCount,
  },
}));

// Mock React subcomponents to avoid rendering full DOM trees
vi.mock("@/components/faq", () => ({ FAQSection: () => null }));
vi.mock("@/components/trust-badges", () => ({ TrustBadgesGroup: () => null }));
vi.mock("@/components/live-demo", () => ({ LiveDemo: () => null }));

import HomePage from "@/app/(public)/page";

describe("homepage metrics (finding #19)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("filters out rejected, expired, orphan, and demo stock from homepage metrics", async () => {
    mocks.medCount.mockResolvedValue(12);
    mocks.userCount.mockResolvedValue(5);
    mocks.distCount.mockResolvedValue(8);

    await HomePage();

    expect(mocks.connect).toHaveBeenCalled();
    // Medicine count MUST only include approved and distributed stock and exclude demo records
    expect(mocks.medCount).toHaveBeenCalledWith({
      status: { $in: ["approved", "distributed"] },
      isDemo: { $ne: true },
    });
    // Volunteers and distributions must also exclude demo records
    expect(mocks.userCount).toHaveBeenCalledWith({
      role: "volunteer",
      isDemo: { $ne: true },
    });
    expect(mocks.distCount).toHaveBeenCalledWith({
      status: "delivered",
      isDemo: { $ne: true },
    });
  });

  it("gracefully falls back to 0 when database is unreachable", async () => {
    mocks.medCount.mockRejectedValue(new Error("DB connection timeout"));
    const consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    // Should not throw even when DB fails
    const result = await HomePage();
    expect(result).toBeDefined();
    expect(consoleWarnSpy).toHaveBeenCalled();
  });
});
