import { NextResponse } from "next/server";
import { auth } from "@/auth";
import connectMongoose from "@/lib/db";
import { Volunteer } from "@/models/Volunteer";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { volunteerApplicationSchema } from "@/lib/volunteer-validation";

export async function GET(_req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = session.user.role;
    if (role !== "admin" && role !== "volunteer") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectMongoose();
    const volunteers = await Volunteer.find().sort({ createdAt: -1 }).limit(100).lean();
    return NextResponse.json({ success: true, volunteers });
  } catch (error: unknown) {
    console.error("GET /api/volunteers error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const limit = await rateLimit(req, 5, 1);
    if (!limit.allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const body = volunteerApplicationSchema.parse(await req.json());
    await connectMongoose();

    const volunteer = await Volunteer.create(body);

    return NextResponse.json({ success: true, applicationId: volunteer._id.toString() }, { status: 201 });
  } catch (error: unknown) {
    console.error("Volunteer submission error:", error);
    return NextResponse.json(
      { error: error instanceof z.ZodError ? "Invalid application details" : "Failed to submit application" },
      { status: error instanceof z.ZodError || error instanceof SyntaxError ? 400 : 500 }
    );
  }
}
