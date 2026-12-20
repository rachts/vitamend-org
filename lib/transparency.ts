import connectMongoose from "@/lib/db";
import { Distribution } from "@/models/Distribution";
import { Medicine } from "@/models/Medicine";
import type { TransparencyMetrics, TransparencyMonth } from "@/types/transparency";

const emptyMonth = (month: string): TransparencyMonth => ({ month, collected: 0, distributed: 0, pct: 0 });

export async function getTransparencyMetrics(): Promise<TransparencyMetrics> {
  await connectMongoose();
  const now = new Date();
  const year = now.getUTCFullYear();
  const startOfYear = new Date(Date.UTC(year, 0, 1));
  const endOfYear = new Date(Date.UTC(year + 1, 0, 1));

  const [medicineTotals, distributionTotals, clinics, monthlyCollected, monthlyDistributed] = await Promise.all([
    Medicine.aggregate<{ _id: string; total: number }>([
      { $match: { isDemo: { $ne: true } } },
      { $group: { _id: "$status", total: { $sum: "$quantity" } } },
    ]),
    Distribution.aggregate<{ _id: string; total: number }>([
      { $match: { status: "delivered", isDemo: { $ne: true } } },
      { $group: { _id: "$status", total: { $sum: "$quantity" } } },
    ]),
    Distribution.distinct("recipientId", { status: "delivered", recipientType: "hospital", recipientId: { $exists: true, $nin: [null, ""] }, isDemo: { $ne: true } }),
    Medicine.aggregate<{ _id: number; total: number }>([
      { $match: { createdAt: { $gte: startOfYear, $lt: endOfYear }, isDemo: { $ne: true } } },
      { $group: { _id: { $month: "$createdAt" }, total: { $sum: "$quantity" } } },
    ]),
    Distribution.aggregate<{ _id: number; total: number }>([
      { $match: { status: "delivered", distributedAt: { $gte: startOfYear, $lt: endOfYear }, isDemo: { $ne: true } } },
      { $group: { _id: { $month: "$distributedAt" }, total: { $sum: "$quantity" } } },
    ]),
  ]);

  const byStatus = new Map(medicineTotals.map((item) => [item._id, item.total || 0]));
  const distributed = distributionTotals[0]?.total || 0;
  const months = Array.from({ length: now.getUTCMonth() + 1 }, (_, index) => {
    const collected = monthlyCollected.find((item) => item._id === index + 1)?.total || 0;
    const delivered = monthlyDistributed.find((item) => item._id === index + 1)?.total || 0;
    return {
      month: new Date(Date.UTC(year, index, 1)).toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
      collected,
      distributed: delivered,
       pct: collected > 0 ? Math.round((delivered / collected) * 100) : null,
    };
  });

  return {
    totalCollected: Array.from(byStatus.values()).reduce((sum, value) => sum + value, 0),
    totalVerified: (byStatus.get("approved") || 0) + (byStatus.get("distributed") || 0),
    totalRejected: (byStatus.get("rejected") || 0) + (byStatus.get("disposed") || 0),
    totalDistributed: distributed,
    livesImpacted: null,
    partnerClinics: clinics.length,
    volunteerHours: null,
    co2SavedKg: null,
    months: months.length ? months : [emptyMonth(`${year}`)],
    lastUpdated: now.toISOString(),
  };
}

export function isAggregateLocation(location?: string | null): boolean {
  if (!location) return false;
  const trimmed = location.trim();
  // If it has digits (house number, pin code, street number), or address keywords, it is not aggregate
  if (/\d/.test(trimmed)) return false;
  if (/flat|house|floor|street|road|lane|plot|block|building|apt|near|opp|behind/i.test(trimmed)) return false;
  const parts = trimmed.split(",").map((p) => p.trim());
  return parts.length >= 1 && parts.length <= 3 && parts.every((p) => p.length < 35);
}

export interface TransparencyRecordPayload {
  id: string;
  medicineName: string;
  dosage: string | null;
  batchNumber: string | null;
  expiryDate: string | null;
  manufacturer: string | null;
  status: string;
  donorName: string;
  location: string | null;
}

export interface TransparencyRecordInput {
  _id?: unknown;
  id?: string;
  name?: string;
  medicineName?: string;
  dosage?: string | null;
  batchNumber?: string | null;
  expiryDate?: Date | string | null;
  manufacturer?: string | null;
  status?: string;
  donorId?: string | null;
  donorName?: string | null;
  donorAddress?: string | null;
  location?: string | null;
}

export function formatTransparencyRecord(
  medicine: TransparencyRecordInput,
  caller?: { id?: string; role?: string } | null
): TransparencyRecordPayload {
  const isAdmin = caller?.role === "admin";
  const isOwner = Boolean(caller?.id && medicine.donorId && String(medicine.donorId) === String(caller.id));
  const isPrivileged = isAdmin || isOwner;

  const rawLocation = (typeof medicine.location === "string" ? medicine.location : null) ||
                      (typeof medicine.donorAddress === "string" ? medicine.donorAddress : null);
  const safeLocation = isPrivileged
    ? rawLocation
    : (isAggregateLocation(rawLocation) ? rawLocation : null);

  const safeDonorName = isPrivileged
    ? ((typeof medicine.donorName === "string" ? medicine.donorName : null) || "Anonymous Donor")
    : "Anonymous Donor";

  const medName = typeof medicine.name === "string"
    ? medicine.name
    : (typeof medicine.medicineName === "string" ? medicine.medicineName : "");

  return {
    id: medicine._id ? String(medicine._id) : (typeof medicine.id === "string" ? medicine.id : ""),
    medicineName: medName,
    dosage: typeof medicine.dosage === "string" ? medicine.dosage : null,
    batchNumber: typeof medicine.batchNumber === "string" ? medicine.batchNumber : null,
    expiryDate: medicine.expiryDate ? new Date(medicine.expiryDate).toISOString() : null,
    manufacturer: typeof medicine.manufacturer === "string" ? medicine.manufacturer : null,
    status: typeof medicine.status === "string" ? medicine.status : "pending",
    donorName: safeDonorName,
    location: safeLocation,
  };
}
