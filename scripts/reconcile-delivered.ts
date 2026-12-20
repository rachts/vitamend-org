import mongoose from "mongoose";
import * as dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { Inventory } from "../models/Inventory";
import { Distribution, DistributionRecipient } from "../models/Distribution";

// Load environment variables (.env.local first, fallback to .env)
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

export interface ReconcileIssue {
  inventoryId: string;
  medicineName: string;
  issueType: "missing_distribution" | "unmarked_inventory";
  description: string;
  actionPlanned: string;
}

export interface ReconcileResult {
  dryRun: boolean;
  totalDistributedInventory: number;
  totalDeliveredDistributions: number;
  missingDistributionsCount: number;
  unmarkedInventoryCount: number;
  createdDistributionsCount: number;
  updatedInventoryCount: number;
  issues: ReconcileIssue[];
}

/**
 * Reconciles discrepancies between Inventory (warehouse storage tracker)
 * and Distribution (authoritative source of truth for deliveries).
 *
 * @param apply When true, executes DB mutations. When false, runs in safe dry-run mode.
 */
export async function reconcileDeliveredRecords(apply = false): Promise<ReconcileResult> {
  // 1. Fetch all Inventory marked as distributed
  const distributedInventories = await Inventory.find({ status: "distributed" }).lean();

  // 2. Fetch all Distribution records marked as delivered
  const deliveredDistributions = await Distribution.find({ status: "delivered" }).lean();

  const issues: ReconcileIssue[] = [];
  let createdDistributionsCount = 0;
  let updatedInventoryCount = 0;
  let missingDistributionsCount = 0;

  // Check 1: Inventory is marked "distributed", but no matching delivered Distribution exists
  for (const inv of distributedInventories) {
    const invIdStr = String(inv._id);
    const medIdStr = String(inv.medicineId);

    const hasMatch = deliveredDistributions.some(
      (d) => String(d.inventoryId) === invIdStr || String(d.inventoryId) === medIdStr
    );

    if (!hasMatch) {
      missingDistributionsCount++;

      // Derive recipient name from location (e.g., "Delivered to AIIMS, New Delhi" -> "AIIMS, New Delhi")
      let recipientName = "Community Clinic / Hospital";
      if (inv.location && inv.location.toLowerCase().startsWith("delivered to ")) {
        recipientName = inv.location.substring(13).trim();
      } else if (inv.location && inv.location !== "Main Warehouse") {
        recipientName = inv.location.trim();
      }

      const issue: ReconcileIssue = {
        inventoryId: invIdStr,
        medicineName: inv.name,
        issueType: "missing_distribution",
        description: `Inventory ${invIdStr} (${inv.name}) has status "distributed" at "${inv.location}", but no matching Distribution document exists.`,
        actionPlanned: `Create Distribution document: recipient "${recipientName}", status "delivered", quantity ${inv.quantity > 0 ? inv.quantity : 1}.`,
      };
      issues.push(issue);

      if (apply) {
        await Distribution.create({
          inventoryId: invIdStr,
          recipientType: "hospital" as typeof DistributionRecipient[number],
          recipientName,
          quantity: inv.quantity > 0 ? inv.quantity : 1,
          status: "delivered",
          distributedAt: inv.updatedAt || new Date(),
          deliveryProof: "reconciled_from_legacy_inventory",
          notes: `Reconciled from legacy distributed inventory record ${invIdStr} (${inv.name})`,
          isDemo: inv.isDemo ?? false,
        });
        createdDistributionsCount++;
      }
    }
  }

  // Check 2: Distribution is marked "delivered", but Inventory quantity is 0 and status is not "distributed"
  let unmarkedInventoryCount = 0;
  for (const dist of deliveredDistributions) {
    const inv = await Inventory.findById(dist.inventoryId);
    if (inv && inv.status !== "distributed" && inv.quantity === 0) {
      unmarkedInventoryCount++;
      const issue: ReconcileIssue = {
        inventoryId: String(inv._id),
        medicineName: inv.name,
        issueType: "unmarked_inventory",
        description: `Inventory ${inv._id} (${inv.name}) has quantity 0 with a delivered Distribution, but status is "${inv.status}".`,
        actionPlanned: `Update Inventory status from "${inv.status}" to "distributed".`,
      };
      issues.push(issue);

      if (apply) {
        inv.status = "distributed";
        await inv.save();
        updatedInventoryCount++;
      }
    }
  }

  return {
    dryRun: !apply,
    totalDistributedInventory: distributedInventories.length,
    totalDeliveredDistributions: deliveredDistributions.length,
    missingDistributionsCount,
    unmarkedInventoryCount,
    createdDistributionsCount,
    updatedInventoryCount,
    issues,
  };
}

async function main() {
  const apply = process.argv.includes("--apply");
  const mongoUri = apply
    ? process.env.MONGODB_URI
    : (process.env.MONGODB_URI_READ_ONLY || process.env.MONGODB_URI);

  if (!mongoUri) {
    console.error("❌ MONGODB_URI or MONGODB_URI_READ_ONLY is required.");
    process.exit(1);
  }

  if (apply) {
    const allowNonLocal = process.argv.includes("--yes-i-mean-prod") || process.env.ALLOW_NON_LOCAL_WRITES === "1";
    const isRemote = mongoUri.includes("mongodb+srv") || (!mongoUri.includes("localhost") && !mongoUri.includes("127.0.0.1"));
    if (isRemote && !allowNonLocal) {
      console.error("❌ Refusing to run write operations against non-localhost or remote MongoDB URI.");
      console.error("To override this guard, pass --yes-i-mean-prod or set ALLOW_NON_LOCAL_WRITES=1.");
      process.exit(1);
    }
  }

  console.log(`Connecting to MongoDB (${apply ? "APPLY / WRITE" : "DRY RUN / SAFE"})...`);
  await mongoose.connect(mongoUri);

  try {
    const result = await reconcileDeliveredRecords(apply);
    console.log("\n========================================================");
    console.log(`DELIVERY SOURCE-OF-TRUTH RECONCILIATION (${result.dryRun ? "DRY RUN" : "APPLIED"})`);
    console.log("========================================================");
    console.log(`Total Distributed Inventory rows:   ${result.totalDistributedInventory}`);
    console.log(`Total Delivered Distribution rows:  ${result.totalDeliveredDistributions}`);
    console.log(`Missing Distribution records:       ${result.missingDistributionsCount}`);
    console.log(`Unmarked 0-qty Inventory records:   ${result.unmarkedInventoryCount}`);

    if (result.dryRun) {
      console.log(`\n[DRY RUN] Would create ${result.missingDistributionsCount} Distribution documents.`);
      console.log(`[DRY RUN] Would update ${result.unmarkedInventoryCount} Inventory documents.`);
      console.log(`[DRY RUN] No changes were written to the database. Run with --apply to apply.`);
    } else {
      console.log(`\n[APPLIED] Successfully created ${result.createdDistributionsCount} Distribution documents.`);
      console.log(`[APPLIED] Successfully updated ${result.updatedInventoryCount} Inventory documents.`);
    }

    if (result.issues.length > 0) {
      console.log("\nDiscrepancy Details:");
      for (const issue of result.issues) {
        console.log(`- [${issue.issueType}] ${issue.description}`);
        console.log(`  -> Planned Action: ${issue.actionPlanned}`);
      }
    }
  } finally {
    await mongoose.disconnect();
  }
}

// Execute CLI only when invoked directly
if (
  process.env.NODE_ENV !== "test" &&
  process.argv[1] &&
  (process.argv[1].endsWith("reconcile-delivered.ts") || process.argv[1].endsWith("reconcile-delivered"))
) {
  main().catch((err) => {
    console.error("❌ Reconciliation failed:", err);
    process.exit(1);
  });
}
