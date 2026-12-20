import { describe, expect, it, vi, beforeEach } from "vitest";
import { parseDemoBatchNumbers, formatReportMarkdown, inspectDatabase } from "@/scripts/inspect-data";
import path from "path";

const mocks = vi.hoisted(() => ({
  medicineCount: vi.fn(),
  inventoryCount: vi.fn(),
  distributionCount: vi.fn(),
  userCount: vi.fn(),
  verificationLogCount: vi.fn(),
  medicineAggregate: vi.fn(),
  userExists: vi.fn(),
}));

vi.mock("@/models/Medicine", () => ({
  Medicine: {
    countDocuments: mocks.medicineCount,
    aggregate: mocks.medicineAggregate,
  },
}));

vi.mock("@/models/Inventory", () => ({
  Inventory: {
    countDocuments: mocks.inventoryCount,
  },
}));

vi.mock("@/models/Distribution", () => ({
  Distribution: {
    countDocuments: mocks.distributionCount,
  },
}));

vi.mock("@/models/User", () => ({
  default: {
    countDocuments: mocks.userCount,
    exists: mocks.userExists,
  },
  User: {
    countDocuments: mocks.userCount,
    exists: mocks.userExists,
  },
}));

vi.mock("@/models/VerificationLog", () => ({
  VerificationLog: {
    countDocuments: mocks.verificationLogCount,
  },
}));

describe("inspect-data script", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("extracts seed demo batch numbers dynamically without hardcoding", () => {
    const seedPath = path.resolve(process.cwd(), "scripts/seed-demo.ts");
    const batches = parseDemoBatchNumbers(seedPath);
    expect(batches).toBeInstanceOf(Array);
    expect(batches.length).toBeGreaterThan(0);
    expect(batches).toContain("DL650-24A");
    expect(batches).toContain("AUG-X982");
    expect(batches).toContain("GLY-773B");
    expect(batches).toContain("TEL-40-11");
  });

  it("formats inspection report into a structured markdown table", () => {
    const markdown = formatReportMarkdown({
      totals: {
        medicines: 42,
        inventory: 15,
        distribution: 8,
        users: 12,
        verificationLogs: 90,
      },
      medicineStats: {
        byStatus: { approved: 20, under_review: 12, rejected: 10 },
        seedBatchMatches: {
          batches: ["DL650-24A", "AUG-X982"],
          count: 2,
        },
        whatsappDonorCount: 5,
        isDemoCount: 0,
      },
      demoUsers: {
        pharmacistExists: true,
        donorExists: false,
      },
    });

    expect(markdown).toContain("# Database Inspection Report (Read-Only)");
    expect(markdown).toContain("| **Medicine** | 42 |");
    expect(markdown).toContain("| **Inventory** | 15 |");
    expect(markdown).toContain("| Status: `approved` | 20 |");
    expect(markdown).toContain("⚠️ YES (Demo Account Present)");
    expect(markdown).toContain("✅ NO");
  });

  it("gathers read-only counts across all collections without performing writes", async () => {
    mocks.medicineCount
      .mockResolvedValueOnce(50) // Total medicines
      .mockResolvedValueOnce(4)  // Seed batch matches
      .mockResolvedValueOnce(2)  // WhatsApp donors
      .mockResolvedValueOnce(0); // isDemo matches

    mocks.inventoryCount.mockResolvedValue(25);
    mocks.distributionCount.mockResolvedValue(10);
    mocks.userCount.mockResolvedValue(8);
    mocks.verificationLogCount.mockResolvedValue(120);
    mocks.medicineAggregate.mockResolvedValue([
      { _id: "approved", count: 30 },
      { _id: "rejected", count: 20 },
    ]);
    mocks.userExists
      .mockResolvedValueOnce({ _id: "admin-id" }) // pharmacist@vitamend.org
      .mockResolvedValueOnce(null);               // donor@example.com

    const report = await inspectDatabase();

    expect(report.totals).toEqual({
      medicines: 50,
      inventory: 25,
      distribution: 10,
      users: 8,
      verificationLogs: 120,
    });
    expect(report.medicineStats.byStatus).toEqual({
      approved: 30,
      rejected: 20,
    });
    expect(report.medicineStats.seedBatchMatches.count).toBe(4);
    expect(report.medicineStats.whatsappDonorCount).toBe(2);
    expect(report.medicineStats.isDemoCount).toBe(0);
    expect(report.demoUsers.pharmacistExists).toBe(true);
    expect(report.demoUsers.donorExists).toBe(false);
  });
});
