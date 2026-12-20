import { NextResponse } from "next/server";
import connectMongoose from "@/lib/db";
import { Medicine } from "@/models/Medicine";
import { User } from "@/models/User";
import { Distribution } from "@/models/Distribution";
import { rateLimit } from "@/lib/rate-limit";

export const revalidate = 60;

export async function GET(req?: Request) {
  try {
    if (req) {
      const limit = await rateLimit(req, 60, 1);
      if (!limit.allowed) {
        return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
      }
    }

    await connectMongoose();

    const [
      medicinesDonated,
      approvedDonations,
      rejectedDonations,
      distributedMedicines,
      volunteers,
       clinics
    ] = await Promise.all([
       Medicine.aggregate<{ total: number }>([{ $match: { isDemo: { $ne: true } } }, { $group: { _id: null, total: { $sum: "$quantity" } } }]),
      Medicine.countDocuments({ status: { $in: ["approved", "distributed", "disposed"] }, isDemo: { $ne: true } }),
      Medicine.countDocuments({ status: "rejected", isDemo: { $ne: true } }),
       Distribution.aggregate<{ total: number }>([{ $match: { status: "delivered", isDemo: { $ne: true } } }, { $group: { _id: null, total: { $sum: "$quantity" } } }]),
      User.countDocuments({ role: "volunteer", isDemo: { $ne: true } }),
       Distribution.distinct("recipientId", { status: "delivered", recipientType: "hospital", recipientId: { $exists: true, $nin: [null, ""] }, isDemo: { $ne: true } })
    ]);

    // Track actual patients treated via Distribution model, or omit if not tracked
    const peopleHelped = null; // Patient outcomes are not tracked.

    return NextResponse.json({
      success: true,
      stats: {
        medicinesDonated: medicinesDonated[0]?.total ?? 0,
        approvedDonations,
        rejectedDonations,
        distributedMedicines: distributedMedicines[0]?.total ?? 0,
        peopleHelped,
        volunteers,
        activeClinics: clinics.length
      }
    });
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error && error.digest === "DYNAMIC_SERVER_USAGE") {
      throw error;
    }
    console.error("Stats API error:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch stats" }, { status: 500 });
  }
}
