import { NextResponse } from "next/server";
import { auth } from "@/auth";
import connectMongoose from "@/lib/db";
import { Inventory } from "@/models/Inventory";
import { rateLimit } from "@/lib/rate-limit";
import { isUnexpiredDate } from "@/lib/stock-lifecycle";

interface RawInventoryItem {
  _id: unknown;
  medicineId: string;
  name: string;
  genericName?: string;
  category?: string;
  quantity: number;
  batchNumber?: string;
  expiryDate: Date | string;
  manufacturer?: string;
  location: string;
  status: string;
  donationId: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export async function GET(req: Request) {
  try {
    if (!(await rateLimit(req, 100)).success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.user.role !== "admin" && session.user.role !== "volunteer") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const location = searchParams.get("location");
    const category = searchParams.get("category");
    const minExpiry = searchParams.get("minExpiry");

    const rawPage = searchParams.get("page") ?? "1";
    const rawLimit = searchParams.get("limit") ?? "20";
    const page = Math.max(1, Math.min(100000, Number.parseInt(rawPage, 10) || 1));
    const limit = Math.max(1, Math.min(100, Number.parseInt(rawLimit, 10) || 20));

    await connectMongoose();

    const query: Record<string, unknown> = {};
    if (status) query.status = status;
    if (location) query.location = location;
    if (category && category !== "All Stock") query.category = category;
    if (minExpiry) {
      const parsedMin = new Date(minExpiry);
      if (!Number.isNaN(parsedMin.getTime())) {
        query.expiryDate = { $gte: parsedMin, $exists: true };
      }
    }

    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Inventory.find(query).sort({ expiryDate: 1 }).skip(skip).limit(limit).lean(),
      Inventory.countDocuments(query),
    ]);

    const now = new Date();
    const enrichedItems = (items as unknown as RawInventoryItem[]).map((item) => {
      if (!item.expiryDate) {
        console.warn(`[Inventory] Record ${item._id} is missing expiryDate`);
        return { ...item, daysUntilExpiry: null };
      }
      const expiry = new Date(item.expiryDate);
      if (Number.isNaN(expiry.getTime())) {
        console.warn(`[Inventory] Record ${item._id} has invalid expiryDate: ${item.expiryDate}`);
        return { ...item, daysUntilExpiry: null };
      }
      const diffTime = expiry.getTime() - now.getTime();
      const daysUntilExpiry = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      return { ...item, daysUntilExpiry };
    });

    return NextResponse.json({
      items: enrichedItems,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error: unknown) {
    console.error("GET /api/inventory error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    if (!(await rateLimit(req, 30)).success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.user.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const { name, quantity, expiryDate, genericName, category, batchNumber, manufacturer, location, status } = body;

    if (!name || typeof name !== "string" || !name.trim() || name.length > 300) {
      return NextResponse.json({ error: "Medicine name is required" }, { status: 400 });
    }

    const parsedQty = Number(quantity);
    if (typeof quantity !== "number" || !Number.isInteger(parsedQty) || parsedQty <= 0 || parsedQty > 100000) {
      return NextResponse.json({ error: "Quantity must be a positive number" }, { status: 400 });
    }

    if (typeof expiryDate !== "string" || !expiryDate) {
      return NextResponse.json({ error: "Expiry date is required" }, { status: 400 });
    }

    const parsedExpiry = new Date(expiryDate);
    if (Number.isNaN(parsedExpiry.getTime())) {
      return NextResponse.json({ error: "Invalid expiry date format" }, { status: 400 });
    }

    const now = new Date();
    if (!isUnexpiredDate(expiryDate, now.getTime())) {
      return NextResponse.json({ error: "Medicine is already expired and cannot be added to inventory" }, { status: 400 });
    }

    for (const value of [genericName, category, batchNumber, manufacturer, location]) {
      if (value !== undefined && (typeof value !== "string" || value.length > 300)) {
        return NextResponse.json({ error: "Invalid inventory fields" }, { status: 400 });
      }
    }

    await connectMongoose();

    const uniqueId = `MED-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const donationId = `DON-${crypto.randomUUID()}`;

    const newInventory = await Inventory.create({
      medicineId: uniqueId,
      name: name.trim(),
      genericName: genericName ? String(genericName).trim() : undefined,
      category: category ? String(category).trim() : "General",
      quantity: parsedQty,
      batchNumber: batchNumber ? String(batchNumber).trim() : undefined,
      expiryDate: parsedExpiry,
      manufacturer: manufacturer ? String(manufacturer).trim() : undefined,
      location: location ? String(location).trim() : "Main Warehouse",
      status: ["available", "reserved"].includes(String(status)) ? status : "available",
      donationId,
    });

    return NextResponse.json(
      {
        success: true,
        data: newInventory,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("POST /api/inventory error:", error);
    return NextResponse.json({ error: "Failed to create inventory record" }, { status: 500 });
  }
}
