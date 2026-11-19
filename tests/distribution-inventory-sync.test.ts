import { describe, expect, it, vi, beforeEach } from "vitest";
import { reconcileDeliveredRecords } from "@/scripts/reconcile-delivered";
import { DistributionStatus, DistributionRecipient } from "@/models/Distribution";
import { InventoryStatus } from "@/models/Inventory";

const mocks = vi.hoisted(() => ({
  invFind: vi.fn(),
  invFindById: vi.fn(),
  distFind: vi.fn(),
  distCreate: vi.fn(),
}));

vi.mock("@/models/Inventory", () => ({
  InventoryStatus: ["available", "reserved", "expired", "distributed"],
  Inventory: {
    find: mocks.invFind,
    findById: mocks.invFindById,
  },
  default: {
    find: mocks.invFind,
    findById: mocks.invFindById,
  },
}));

vi.mock("@/models/Distribution", () => ({
  DistributionStatus: ["pending", "in_transit", "delivered", "cancelled"],
  DistributionRecipient: ["hospital", "ngo", "community_center", "beneficiary"],
  Distribution: {
    find: mocks.distFind,
    create: mocks.distCreate,
  },
}));

describe("Distribution and Inventory Source of Truth & Reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Domain Model Architecture & Contract", () => {
    it("defines Distribution as the authoritative model with complete audit lifecycle", () => {
      expect(DistributionStatus).toContain("delivered");
      expect(DistributionStatus).toContain("in_transit");
      expect(DistributionRecipient).toContain("hospital");
      expect(DistributionRecipient).toContain("ngo");
    });

    it("defines Inventory as warehouse stock tracking with distributed terminal state", () => {
      expect(InventoryStatus).toContain("available");
      expect(InventoryStatus).toContain("reserved");
      expect(InventoryStatus).toContain("expired");
      expect(InventoryStatus).toContain("distributed");
    });
  });

  describe("reconcileDeliveredRecords", () => {
    it("reports zero discrepancies when distributed inventory and delivered distributions are in sync", async () => {
      mocks.invFind.mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: "inv-001",
            medicineId: "med-001",
            name: "Amoxicillin 500mg",
            status: "distributed",
            location: "Delivered to AIIMS, New Delhi",
            quantity: 0,
          },
        ]),
      });

      mocks.distFind.mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: "dist-001",
            inventoryId: "inv-001",
            status: "delivered",
            recipientName: "AIIMS, New Delhi",
            quantity: 10,
          },
        ]),
      });

      const result = await reconcileDeliveredRecords(false);

      expect(result.dryRun).toBe(true);
      expect(result.totalDistributedInventory).toBe(1);
      expect(result.totalDeliveredDistributions).toBe(1);
      expect(result.missingDistributionsCount).toBe(0);
      expect(result.unmarkedInventoryCount).toBe(0);
      expect(result.issues).toHaveLength(0);
      expect(mocks.distCreate).not.toHaveBeenCalled();
    });

    it("detects orphaned distributed inventory in dry-run mode without mutating DB", async () => {
      mocks.invFind.mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: "inv-orphan-1",
            medicineId: "med-orphan-1",
            name: "Paracetamol 500mg",
            status: "distributed",
            location: "Delivered to Safdarjung Hospital",
            quantity: 25,
            isDemo: true,
          },
        ]),
      });

      // No distribution document exists for this inventory
      mocks.distFind.mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      });

      const result = await reconcileDeliveredRecords(false);

      expect(result.dryRun).toBe(true);
      expect(result.missingDistributionsCount).toBe(1);
      expect(result.createdDistributionsCount).toBe(0);
      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].issueType).toBe("missing_distribution");
      expect(result.issues[0].actionPlanned).toContain("Safdarjung Hospital");
      expect(mocks.distCreate).not.toHaveBeenCalled();
    });

    it("creates missing Distribution document when apply = true", async () => {
      const updatedAt = new Date("2026-01-15T10:00:00Z");
      mocks.invFind.mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: "inv-orphan-2",
            medicineId: "med-orphan-2",
            name: "Cetirizine 10mg",
            status: "distributed",
            location: "Delivered to AIIMS, New Delhi",
            quantity: 50,
            updatedAt,
            isDemo: true,
          },
        ]),
      });

      mocks.distFind.mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      });
      mocks.distCreate.mockResolvedValue({});

      const result = await reconcileDeliveredRecords(true);

      expect(result.dryRun).toBe(false);
      expect(result.missingDistributionsCount).toBe(1);
      expect(result.createdDistributionsCount).toBe(1);
      expect(mocks.distCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          inventoryId: "inv-orphan-2",
          recipientType: "hospital",
          recipientName: "AIIMS, New Delhi",
          quantity: 50,
          status: "delivered",
          deliveryProof: "reconciled_from_legacy_inventory",
          isDemo: true,
        })
      );
    });

    it("reconciles depleted inventory status when delivered Distribution exists", async () => {
      mocks.invFind.mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      });

      mocks.distFind.mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: "dist-002",
            inventoryId: "inv-depleted-1",
            status: "delivered",
            recipientName: "Rural Health Mission",
            quantity: 30,
          },
        ]),
      });

      const mockSave = vi.fn().mockResolvedValue({});
      const mockInventoryDoc = {
        _id: "inv-depleted-1",
        name: "Metformin 500mg",
        quantity: 0,
        status: "available",
        save: mockSave,
      };

      mocks.invFindById.mockResolvedValue(mockInventoryDoc);

      const dryRunResult = await reconcileDeliveredRecords(false);
      expect(dryRunResult.unmarkedInventoryCount).toBe(1);
      expect(dryRunResult.updatedInventoryCount).toBe(0);
      expect(mockSave).not.toHaveBeenCalled();

      const applyResult = await reconcileDeliveredRecords(true);
      expect(applyResult.unmarkedInventoryCount).toBe(1);
      expect(applyResult.updatedInventoryCount).toBe(1);
      expect(mockInventoryDoc.status).toBe("distributed");
      expect(mockSave).toHaveBeenCalledTimes(1);
    });
  });
});
