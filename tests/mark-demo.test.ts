import { describe, expect, it, vi, beforeEach } from "vitest";
import { markDemoRecords } from "@/scripts/mark-demo";

const mocks = vi.hoisted(() => ({
  medCount: vi.fn(),
  medFind: vi.fn(),
  medUpdateMany: vi.fn(),
  invCount: vi.fn(),
  invUpdateMany: vi.fn(),
  userCount: vi.fn(),
  userUpdateMany: vi.fn(),
  logCount: vi.fn(),
  logUpdateMany: vi.fn(),
}));

vi.mock("@/models/Medicine", () => ({
  Medicine: {
    countDocuments: mocks.medCount,
    find: mocks.medFind,
    updateMany: mocks.medUpdateMany,
  },
}));

vi.mock("@/models/Inventory", () => ({
  Inventory: {
    countDocuments: mocks.invCount,
    updateMany: mocks.invUpdateMany,
  },
}));

vi.mock("@/models/User", () => ({
  default: {
    countDocuments: mocks.userCount,
    updateMany: mocks.userUpdateMany,
  },
  User: {
    countDocuments: mocks.userCount,
    updateMany: mocks.userUpdateMany,
  },
}));

vi.mock("@/models/VerificationLog", () => ({
  VerificationLog: {
    countDocuments: mocks.logCount,
    updateMany: mocks.logUpdateMany,
  },
}));

describe("mark-demo script", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("performs a safe dry-run by default without mutating records", async () => {
    mocks.medCount.mockResolvedValue(4);
    mocks.invCount.mockResolvedValue(2);
    mocks.userCount.mockResolvedValue(2);
    mocks.medFind.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: "med-1" }, { _id: "med-2" }]),
      }),
    });
    mocks.logCount.mockResolvedValue(8);

    const result = await markDemoRecords(false);

    expect(result.dryRun).toBe(true);
    expect(result.medicinesMatched).toBe(4);
    expect(result.inventoryMatched).toBe(2);
    expect(result.usersMatched).toBe(2);
    expect(result.logsMatched).toBe(8);

    // Assert NO update calls were made
    expect(mocks.medUpdateMany).not.toHaveBeenCalled();
    expect(mocks.invUpdateMany).not.toHaveBeenCalled();
    expect(mocks.userUpdateMany).not.toHaveBeenCalled();
    expect(mocks.logUpdateMany).not.toHaveBeenCalled();
  });

  it("updates matching records with isDemo: true when apply is true", async () => {
    mocks.medCount.mockResolvedValue(4);
    mocks.invCount.mockResolvedValue(2);
    mocks.userCount.mockResolvedValue(2);
    mocks.medFind.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([{ _id: "med-1" }]),
      }),
    });
    mocks.logCount.mockResolvedValue(4);

    mocks.medUpdateMany.mockResolvedValue({ modifiedCount: 4 });
    mocks.invUpdateMany.mockResolvedValue({ modifiedCount: 2 });
    mocks.userUpdateMany.mockResolvedValue({ modifiedCount: 2 });
    mocks.logUpdateMany.mockResolvedValue({ modifiedCount: 4 });

    const result = await markDemoRecords(true);

    expect(result.dryRun).toBe(false);
    expect(result.medicinesUpdated).toBe(4);
    expect(result.inventoryUpdated).toBe(2);
    expect(result.usersUpdated).toBe(2);
    expect(result.logsUpdated).toBe(4);

    expect(mocks.medUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ isDemo: { $ne: true } }),
      { $set: { isDemo: true } }
    );
    expect(mocks.invUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ isDemo: { $ne: true } }),
      { $set: { isDemo: true } }
    );
  });
});
