import { NextResponse } from "next/server";
import crypto from "crypto";
import { auth } from "@/auth";
import connectMongoose from "@/lib/db";
import { User } from "@/models/User";
import { Medicine } from "@/models/Medicine";

export async function POST(req: Request) {
  void req;
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectMongoose();
  const userId = session.user.id;

  // 1. Anonymize all donation records associated with this donor while preserving donorId for audit
  await Medicine.updateMany(
    { donorId: userId },
    {
      $set: {
        donorName: "Deleted",
        donorEmail: null,
        donorPhone: null,
      },
    }
  );

  // 2. Soft-delete user document, scrub PII, randomize password, bump tokenVersion to invalidate sessions
  const user = await User.findById(userId);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  user.deletedAt = new Date();
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.name = "Deleted User";
  user.email = `deleted_${user._id}_${Date.now()}@deleted.vitamend.org`;
  user.phone = undefined;
  user.address = undefined;
  user.password = crypto.randomUUID();
  await user.save();

  return NextResponse.json({
    success: true,
    message: "Account and personal data anonymized and deleted successfully.",
  });
}
