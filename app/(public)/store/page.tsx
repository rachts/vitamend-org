import type { Metadata } from "next";
import Link from "next/link";
import connectMongoose from "@/lib/db";
import { Inventory } from "@/models/Inventory";
import { TrustBadge } from "@/components/trust-badges";
import {
  Package,
  Clock,
  MapPin,
  Building2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Public Essential Medicine Store & Allocation Registry",
  description:
    "Browse verified, non-expired surplus medical supplies available for allocation to verified charitable dispensaries and NGO partners.",
};

interface StoreItem {
  _id: string;
  medicineId: string;
  name: string;
  genericName?: string;
  category?: string;
  quantity: number;
  batchNumber?: string;
  expiryDate: string;
  manufacturer?: string;
  location: string;
  status: string;
  daysLeft: number;
  isDemo?: boolean;
}

async function getStoreInventory(): Promise<StoreItem[]> {
  try {
    await connectMongoose();
    const items = await Inventory.find({ status: "available", isDemo: { $ne: true } })
      .select("medicineId name genericName category quantity batchNumber expiryDate manufacturer location status isDemo")
      .sort({ expiryDate: 1 })
      .limit(50)
      .lean();

    const now = new Date();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return items.map((item: any) => {
      const expiry = new Date(item.expiryDate);
      const diffTime = expiry.getTime() - now.getTime();
      const daysLeft = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
      return {
        _id: String(item._id),
        medicineId: item.medicineId,
        name: item.name,
        genericName: item.genericName,
        category: item.category || "General",
        quantity: item.quantity,
        batchNumber: item.batchNumber,
        expiryDate: expiry.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }),
        manufacturer: item.manufacturer || "Certified Manufacturer",
        location: item.location || "Main Storage Hub",
        status: item.status,
        daysLeft,
        isDemo: Boolean(item.isDemo),
      };
    });
  } catch (error) {
    console.error("Error fetching store inventory:", error);
    return [];
  }
}

export default async function PublicStorePage() {
  const inventory = await getStoreInventory();

  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#3E492B] font-sans pt-24 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-10">
        {/* Hero Banner */}
        <div className="rounded-lg border border-[#D8D2C4] bg-white p-8 sm:p-10 relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#EDE9DF] text-[#1C1A14] text-xs font-semibold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-[#2C3320]" /> Available Medicines Catalog
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-medium tracking-tight text-[#1C1A14]">
              Verified Essential Medicines
            </h1>
            <p className="text-base text-[#5C5545] leading-relaxed font-sans">
              Inventory of OCR-scanned, pharmacist-verified surplus medicines available for allocation to verified charitable dispensaries and NGO partners serving poor patients free.
            </p>
            <div className="pt-1 flex flex-wrap gap-2">
              <TrustBadge variant="ai" size="sm" />
              <TrustBadge variant="pharmacist" size="sm" />
              <TrustBadge variant="cdsco" size="sm" />
            </div>
          </div>

          <div className="w-full md:w-auto shrink-0 flex flex-col items-center md:items-end gap-2">
            <Link href="/clinics#request" className="bg-[#2C3320] text-white text-xs px-5 py-2.5 rounded-md hover:bg-[#3D4A2E] transition-colors flex items-center gap-2">
              Request Partner Allocation <ArrowRight className="w-4 h-4" />
            </Link>
            <span className="text-[11px] font-mono text-[#5C5545]">Sorted by nearest expiry</span>
          </div>
        </div>

        {/* Inventory Store Cards */}
        {inventory.length === 0 ? (
          <div className="rounded-lg border border-[#D8D2C4] bg-white p-12 text-center space-y-5 max-w-2xl mx-auto my-12">
            <div className="w-14 h-14 rounded-md bg-[#EDE9DF] flex items-center justify-center mx-auto text-[#2C3320] border border-[#D8D2C4]">
              <Package className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-2xl font-serif text-[#1C1A14]">No Available Stock Currently</h2>
              <p className="text-sm text-[#5C5545] mt-2 max-w-md mx-auto leading-relaxed">
                All previously verified medicines have been dispatched to verified charitable dispensaries and NGO partners. Donate sealed, unexpired surplus to replenish inventory.
              </p>
            </div>
            <div className="pt-2">
              <Link href="/donate" className="bg-[#2C3320] text-white hover:bg-[#3D4A2E] inline-flex items-center gap-2 text-sm px-5 py-2.5 rounded-md transition-colors">
                Donate a Medicine <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {inventory.map((item) => {
              const isExpiringSoon = item.daysLeft < 90;
              return (
                <div
                  key={item._id}
                  className="rounded-md border border-[#D8D2C4] bg-white p-6 flex flex-col justify-between transition-colors"
                >
                  <div className="space-y-4">
                    {/* Header Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono uppercase tracking-wider bg-[#F5F2EC] text-[#3E492B]/70 px-2.5 py-1 rounded border border-[#DDD8CF]">
                          {item.category}
                        </span>
                        {item.isDemo && (
                          <span className="inline-flex items-center text-[10px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded uppercase tracking-wider">
                            DEMO
                          </span>
                        )}
                      </div>
                      {isExpiringSoon ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                          <AlertTriangle className="w-3 h-3 text-amber-600" /> EXPIRES SOON
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> VERIFIED
                        </span>
                      )}
                    </div>

                    {/* Title & Generic Name */}
                    <div>
                      <h3 className="text-xl font-serif font-medium text-[#3E492B] line-clamp-1">{item.name}</h3>
                      {item.genericName && (
                        <p className="text-xs text-[#3E492B]/70 italic mt-0.5">{item.genericName}</p>
                      )}
                    </div>

                    {/* Details List */}
                    <div className="space-y-2 pt-2 border-t border-[#DDD8CF]/60 text-xs">
                      <div className="flex justify-between items-center text-[#3E492B]/80">
                        <span className="text-[#3E492B]/60 flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-[#3E492B]" /> Available Quantity:
                        </span>
                        <span className="font-semibold text-[#3E492B]">{item.quantity.toLocaleString()} units</span>
                      </div>

                      <div className="flex justify-between items-center text-[#3E492B]/80">
                        <span className="text-[#3E492B]/60 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-[#3E492B]" /> Manufacturer:
                        </span>
                        <span className="font-medium truncate max-w-[150px]">{item.manufacturer}</span>
                      </div>

                      <div className="flex justify-between items-center text-[#3E492B]/80">
                        <span className="text-[#3E492B]/60 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#3E492B]" /> Storage Location:
                        </span>
                        <span className="font-medium truncate max-w-[150px]">{item.location}</span>
                      </div>

                      <div className="flex justify-between items-center text-[#3E492B]/80 pt-1">
                        <span className="text-[#3E492B]/60 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#3E492B]" /> Expiry Date:
                        </span>
                        <span className="font-mono font-medium text-[#3E492B]">{item.expiryDate} ({item.daysLeft}d left)</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Action */}
                  <div className="mt-6 pt-4 border-t border-[#DDD8CF]/60 flex items-center justify-between">
                    <span className="text-[11px] font-mono text-[#3E492B]/70">ID: #{item.medicineId.slice(-6)}</span>
                    <Link href="/clinics#request" className="text-xs font-semibold text-[#3E492B] hover:underline flex items-center gap-1">
                      Reserve / Allocate <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
