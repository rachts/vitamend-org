import { NextResponse } from "next/server";
import connectMongoose from "@/lib/db";
import { Medicine } from "@/models/Medicine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handlePurge(req);
}

export async function POST(req: Request) {
  return handlePurge(req);
}

async function handlePurge(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectMongoose();
  const result = await Medicine.updateMany(
    { evidenceExpiresAt: { $lt: new Date() }, packagingEvidence: { $exists: true } },
    { $unset: { packagingEvidence: "" } }
  );

  return NextResponse.json({
    success: true,
    purgedCount: result.modifiedCount,
  });
}
