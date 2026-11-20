import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import * as dotenv from "dotenv";
import path from "path";
import fs from "fs";
import User from "../models/User";
import { normalizeEmail, normalizeUserRole } from "../lib/auth-policy";
import { assertSafeWriteTarget } from "./seed-demo";

// Load environment variables (.env.local first, fallback to .env)
const envLocalPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

/**
 * Admin provisioning script for privileged accounts (ngo, volunteer, admin).
 *
 * SECURITY NOTE: Requires shell access on the host and direct database connection
 * credentials; this is not an HTTP security boundary. It is intended for bootstrap
 * or CLI operator provisioning where direct host access is already assumed.
 *
 * Usage:
 *   npx tsx scripts/provision-user.ts --email=user@example.com --name="Jane Doe" --role=volunteer --password="SecurePassword123!"
 */
async function main() {
  const args = process.argv.slice(2);
  const getArg = (name: string) => {
    const match = args.find((a) => a.startsWith(`--${name}=`));
    return match ? match.slice(name.length + 3) : undefined;
  };

  const email = getArg("email");
  const name = getArg("name");
  const role = getArg("role");
  const password = getArg("password");

  if (!email || !name || !role || !password) {
    console.error("Usage: npx tsx scripts/provision-user.ts --email=<email> --name=<name> --role=<role> --password=<password>");
    process.exit(1);
  }

  const validRoles = ["donor", "recipient", "ngo", "volunteer", "admin"];
  const normalizedRole = normalizeUserRole(role);
  if (!validRoles.includes(normalizedRole)) {
    console.error(`Invalid role: ${role}. Valid roles: ${validRoles.join(", ")}`);
    process.exit(1);
  }

  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("MONGODB_URI not found in environment");
    process.exit(1);
  }

  assertSafeWriteTarget(mongoUri);

  await mongoose.connect(mongoUri);
  console.log("Connected to MongoDB.");

  const normalized = normalizeEmail(email);
  const existing = await User.findOne({ email: normalized });
  if (existing) {
    console.log(`User ${normalized} already exists with role: ${existing.role}. Updating role and name.`);
    existing.role = normalizedRole;
    existing.name = name;
    existing.password = password;
    existing.tokenVersion = (existing.tokenVersion || 0) + 1;
    await existing.save();
    console.log(`Updated user ${normalized} successfully.`);
  } else {
    await User.create({
      email: normalized,
      name,
      role: normalizedRole,
      password,
    });
    console.log(`Provisioned user ${normalized} with role ${normalizedRole} successfully.`);
  }

  await mongoose.disconnect();
}

if (process.argv[1] && process.argv[1].endsWith("provision-user.ts")) {
  main().catch((err) => {
    console.error("Provisioning error:", err);
    process.exit(1);
  });
}
