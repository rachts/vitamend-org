import mongoose from "mongoose";
import * as dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { Medicine } from "../models/Medicine";
import { Inventory } from "../models/Inventory";
import { Distribution } from "../models/Distribution";
import User from "../models/User";
import { VerificationLog } from "../models/VerificationLog";

// Load environment variables (.env.local first, fallback to .env)
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

/**
 * Dynamically extracts demo batch numbers from scripts/seed-demo.ts
 * without executing the seed script or hardcoding batch codes.
 */
export function parseDemoBatchNumbers(seedFilePath?: string): string[] {
  const targetPath = seedFilePath || path.resolve(process.cwd(), "scripts/seed-demo.ts");
  if (!fs.existsSync(targetPath)) return [];
  const content = fs.readFileSync(targetPath, "utf-8");
  const matches = content.matchAll(/batchNumber:\s*['"]([^'"]+)['"]/g);
  return Array.from(new Set(Array.from(matches, (m) => m[1])));
}

export interface InspectionReport {
  totals: {
    medicines: number;
    inventory: number;
    distribution: number;
    users: number;
    verificationLogs: number;
  };
  medicineStats: {
    byStatus: Record<string, number>;
    seedBatchMatches: {
      batches: string[];
      count: number;
    };
    whatsappDonorCount: number;
    isDemoCount: number;
  };
  demoUsers: {
    pharmacistExists: boolean;
    donorExists: boolean;
  };
}

/**
 * Executes read-only queries against the connected MongoDB instance.
 * Does not mutate, delete, or create any database records.
 */
export async function inspectDatabase(): Promise<InspectionReport> {
  const seedBatches = parseDemoBatchNumbers();

  const [
    medicinesTotal,
    inventoryTotal,
    distributionTotal,
    usersTotal,
    verificationLogsTotal,
    statusAgg,
    seedBatchCount,
    whatsappDonorCount,
    isDemoCount,
    pharmacistUser,
    donorUser,
  ] = await Promise.all([
    Medicine.countDocuments(),
    Inventory.countDocuments(),
    Distribution.countDocuments(),
    User.countDocuments(),
    VerificationLog.countDocuments(),
    Medicine.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Medicine.countDocuments({ batchNumber: { $in: seedBatches } }),
    Medicine.countDocuments({ donorId: "whatsapp_donor" }),
    Medicine.countDocuments({ isDemo: true } as Record<string, unknown>),
    User.exists({ email: "pharmacist@vitamend.org" }),
    User.exists({ email: "donor@example.com" }),
  ]);

  const byStatus: Record<string, number> = {};
  for (const s of statusAgg) {
    byStatus[s._id || "unknown"] = s.count;
  }

  return {
    totals: {
      medicines: medicinesTotal,
      inventory: inventoryTotal,
      distribution: distributionTotal,
      users: usersTotal,
      verificationLogs: verificationLogsTotal,
    },
    medicineStats: {
      byStatus,
      seedBatchMatches: {
        batches: seedBatches,
        count: seedBatchCount,
      },
      whatsappDonorCount,
      isDemoCount,
    },
    demoUsers: {
      pharmacistExists: Boolean(pharmacistUser),
      donorExists: Boolean(donorUser),
    },
  };
}

export function formatReportMarkdown(report: InspectionReport): string {
  const { totals, medicineStats, demoUsers } = report;

  const statusRows = Object.entries(medicineStats.byStatus)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([status, count]) => `| Status: \`${status}\` | ${count} |`)
    .join("\n");

  const batchList = medicineStats.seedBatchMatches.batches.map((b) => `\`${b}\``).join(", ") || "None found";

  return `
# Database Inspection Report (Read-Only)

### Collection Totals
| Collection | Document Count |
| :--- | :--- |
| **Medicine** | ${totals.medicines} |
| **Inventory** | ${totals.inventory} |
| **Distribution** | ${totals.distribution} |
| **User** | ${totals.users} |
| **VerificationLog** | ${totals.verificationLogs} |

### Medicine Breakdown
| Metric | Value |
| :--- | :--- |
| **Total Medicines** | ${totals.medicines} |
| **Seed Demo Batches Monitored** | ${batchList} |
| **Seed Demo Batch Matches** | ${medicineStats.seedBatchMatches.count} |
| **WhatsApp Donor Submissions** (\`donorId === "whatsapp_donor"\`) | ${medicineStats.whatsappDonorCount} |
| **Marked Demo Records** (\`isDemo === true\`) | ${medicineStats.isDemoCount} |

### Medicine Status Breakdown
| Status | Count |
| :--- | :--- |
${statusRows || "| *No records found* | 0 |"}

### Demo User Accounts
| User Email | Exists in Database? |
| :--- | :--- |
| \`pharmacist@vitamend.org\` | ${demoUsers.pharmacistExists ? "⚠️ YES (Demo Account Present)" : "✅ NO"} |
| \`donor@example.com\` | ${demoUsers.donorExists ? "⚠️ YES (Demo Account Present)" : "✅ NO"} |
`.trim();
}

async function main() {
  // Prefer a dedicated read-only connection for inspection scripts.
  // Falls back to MONGODB_URI if MONGODB_URI_READ_ONLY is not set.
  const mongoUri = process.env.MONGODB_URI_READ_ONLY || process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("❌ Error: MONGODB_URI environment variable is not defined.");
    console.error("Please provide MONGODB_URI_READ_ONLY or MONGODB_URI in .env.local or via your shell environment.");
    process.exit(1);
  }
  console.log("🔍 Connecting to:", mongoUri.substring(0, 50) + "...");

  try {
    await mongoose.connect(mongoUri, {
      dbName: process.env.MONGODB_DB_NAME || "vitamend",
    });
    console.log(`Connected to host: ${mongoose.connection.host}, database: ${mongoose.connection.name}`);
    const report = await inspectDatabase();
    console.log(formatReportMarkdown(report));
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error("❌ Database connection or inspection failed:", err);
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
    process.exit(1);
  }
}

if (process.argv[1] && (process.argv[1].endsWith("inspect-data.ts") || process.argv[1].endsWith("inspect-data.js"))) {
  void main();
}
