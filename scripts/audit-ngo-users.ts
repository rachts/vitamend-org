import mongoose from "mongoose";
import * as dotenv from "dotenv";
import path from "path";
import fs from "fs";
import User from "../models/User";

const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

/**
 * Audits users with role 'ngo' to identify grandfathered accounts.
 * Usage:
 *   npx tsx scripts/audit-ngo-users.ts [--cutoff=YYYY-MM-DD]
 */
export async function auditNgoUsers(cutoffDate?: Date) {
  const query: Record<string, unknown> = { role: "ngo" };
  if (cutoffDate) {
    query.createdAt = { $gte: cutoffDate };
  }

  const users = await User.find(query).select("name email role createdAt").lean();
  return users;
}

async function main() {
  const mongoUri = process.env.MONGODB_URI_READ_ONLY || process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("No MongoDB URI configured.");
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  console.log("Connected to MongoDB for NGO audit.");

  const ngoUsers = await auditNgoUsers();
  console.log(`Found ${ngoUsers.length} NGO accounts:`);
  for (const u of ngoUsers) {
    console.log(` - ${u.email} (${u.name}), created: ${u.createdAt}`);
  }

  await mongoose.disconnect();
}

if (process.argv[1] && process.argv[1].endsWith("audit-ngo-users.ts")) {
  main().catch((err) => {
    console.error("Audit error:", err);
    process.exit(1);
  });
}
