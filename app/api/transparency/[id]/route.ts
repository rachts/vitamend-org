import { NextResponse } from "next/server";
import { auth } from "@/auth";
import connectMongoose from "@/lib/db";
import { Medicine } from "@/models/Medicine";
import { formatTransparencyRecord } from "@/lib/transparency";
import { isValidObjectId } from "mongoose";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, error: "Invalid medicine ID" }, { status: 400 });
    }

    await connectMongoose();
    const session = await auth();

    const medicine = await Medicine.findById(id).lean();
    if (!medicine) {
      return NextResponse.json({ success: false, error: "Medicine record not found" }, { status: 404 });
    }

    const record = formatTransparencyRecord(medicine, session?.user);
    return NextResponse.json({
      success: true,
      record,
    }, {
      headers: {
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (error) {
    console.error("GET /api/transparency/[id] error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}
