import mongoose from "mongoose";
import * as dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { Medicine } from "../models/Medicine";
import { Inventory } from "../models/Inventory";
import User from "../models/User";
import { VerificationLog } from "../models/VerificationLog";
import { parseDemoBatchNumbers } from "./inspect-data";

// Load environment variables (.env.local first, fallback to .env)
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

export interface MarkDemoResult {
  dryRun: boolean;
  medicinesMatched: number;
  inventoryMatched: number;
  usersMatched: number;
  logsMatched: number;
  medicinesUpdated: number;
  inventoryUpdated: number;
  usersUpdated: number;
  logsUpdated: number;
}

export async function markDemoRecords(apply = false): Promise<MarkDemoResult> {
  const seedBatches = parseDemoBatchNumbers();

  const medicineFilter = {
    isDemo: { $ne: true },
    $or: [
      { batchNumber: { $in: seedBatches } },
      { donorId: "whatsapp_donor" },
      { donorEmail: "donor@example.com" },
    ],
  };

  const inventoryFilter = {
    isDemo: { $ne: true },
    $or: [
      { batchNumber: { $in: seedBatches } },
      { location: "Delivered to AIIMS, New Delhi" },
    ],
  };

  const userFilter = {
    isDemo: { $ne: true },
    email: { $in: ["pharmacist@vitamend.org", "donor@example.com"] },
  };

  const [medMatched, invMatched, usrMatched] = await Promise.all([
    Medicine.countDocuments(medicineFilter),
    Inventory.countDocuments(inventoryFilter),
    User.countDocuments(userFilter),
  ]);

  // Find IDs of demo medicines to match associated verification logs
  const demoMeds = await Medicine.find(medicineFilter).select("_id").lean();
  const demoMedIds = demoMeds.map((m) => String(m._id));
  const logFilter = {
    isDemo: { $ne: true },
    medicineId: { $in: demoMedIds },
  };
  const logsMatched = demoMedIds.length > 0 ? await VerificationLog.countDocuments(logFilter) : 0;

  if (!apply) {
    return {
      dryRun: true,
      medicinesMatched: medMatched,
      inventoryMatched: invMatched,
      usersMatched: usrMatched,
      logsMatched,
      medicinesUpdated: 0,
      inventoryUpdated: 0,
      usersUpdated: 0,
      logsUpdated: 0,
    };
  }

  const [medRes, invRes, usrRes, logRes] = await Promise.all([
    Medicine.updateMany(medicineFilter, { $set: { isDemo: true } }),
    Inventory.updateMany(inventoryFilter, { $set: { isDemo: true } }),
    User.updateMany(userFilter, { $set: { isDemo: true } }),
    demoMedIds.length > 0 ? VerificationLog.updateMany(logFilter, { $set: { isDemo: true } }) : { modifiedCount: 0 },
  ]);

  return {
    dryRun: false,
    medicinesMatched: medMatched,
    inventoryMatched: invMatched,
    usersMatched: usrMatched,
    logsMatched,
    medicinesUpdated: medRes.modifiedCount || 0,
    inventoryUpdated: invRes.modifiedCount || 0,
    usersUpdated: usrRes.modifiedCount || 0,
    logsUpdated: logRes.modifiedCount || 0,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const isApply = args.includes("--apply");

  const mongoUri = isApply
    ? process.env.MONGODB_URI
    : process.env.MONGODB_URI_READ_ONLY || process.env.MONGODB_URI;

  if (!mongoUri) {
    console.error("❌ Error: MongoDB connection URI is not defined.");
    console.error("Please provide MONGODB_URI in .env.local or your environment.");
    process.exit(1);
  }

  if (isApply) {
    const allowNonLocal = process.argv.includes("--yes-i-mean-prod") || process.env.ALLOW_NON_LOCAL_WRITES === "1";
    const isRemote = mongoUri.includes("mongodb+srv") || (!mongoUri.includes("localhost") && !mongoUri.includes("127.0.0.1"));
    if (isRemote && !allowNonLocal) {
      console.error("❌ Refusing to run write operations against non-localhost or remote MongoDB URI.");
      console.error("To override this guard, pass --yes-i-mean-prod or set ALLOW_NON_LOCAL_WRITES=1.");
      process.exit(1);
    }
  }

  try {
    console.log(`Connecting to MongoDB (${isApply ? "WRITE MODE --apply" : "DRY-RUN READ-ONLY"})...`);
    await mongoose.connect(mongoUri, {
      dbName: process.env.MONGODB_DB_NAME || "vitamend",
    });

    const result = await markDemoRecords(isApply);

    console.log("\n=========================================");
    console.log(`Demo Data Flagging Report [${result.dryRun ? "DRY-RUN (NO CHANGES MADE)" : "APPLIED"}]`);
    console.log("=========================================");
    console.log(`Medicines matched:    ${result.medicinesMatched} (Updated: ${result.medicinesUpdated})`);
    console.log(`Inventory matched:    ${result.inventoryMatched} (Updated: ${result.inventoryUpdated})`);
    console.log(`Users matched:        ${result.usersMatched} (Updated: ${result.usersUpdated})`);
    console.log(`Logs matched:         ${result.logsMatched} (Updated: ${result.logsUpdated})`);
    console.log("=========================================\n");

    if (result.dryRun && (result.medicinesMatched > 0 || result.inventoryMatched > 0 || result.usersMatched > 0)) {
      console.log("ℹ️  To apply these changes, re-run with: npx tsx scripts/mark-demo.ts --apply\n");
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error("❌ Error running mark-demo script:", err);
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
    process.exit(1);
  }
}

if (process.argv[1] && (process.argv[1].endsWith("mark-demo.ts") || process.argv[1].endsWith("mark-demo.js"))) {
  void main();
}
