/**
 * WAREHOUSE STATE TRACKER: Inventory
 *
 * This model tracks physical warehouse stock, storage location, and batch expiry
 * for medicines in VitaMend custody.
 *
 * NOTE: Distribution (models/Distribution.ts) is the authoritative source of truth
 * for outbound deliveries and fulfilled shipments. When all units of an inventory
 * item are delivered, its status is updated to "distributed" to indicate zero remaining
 * warehouse stock. Verified delivery metrics and shipment counts must be queried from
 * Distribution, which maintains the full recipient and verification audit trail.
 */

import mongoose, { Document, Schema, Model } from "mongoose";

export const InventoryStatus = ["available", "reserved", "expired", "distributed"] as const;

export interface IInventory extends Document {
  medicineId: string;
  name: string;
  genericName?: string;
  category?: string;
  quantity: number;
  batchNumber?: string;
  expiryDate: Date;
  manufacturer?: string;
  location: string;
  status: (typeof InventoryStatus)[number];
  donationId: string;
  isDemo?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const InventorySchema = new Schema<IInventory>(
  {
    medicineId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    genericName: { type: String },
    category: { type: String, default: "General", index: true },
    quantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
    batchNumber: { type: String },
    expiryDate: { type: Date, required: true, index: true },
    manufacturer: { type: String },
    location: { type: String, default: "Main Warehouse", index: true },
    status: { type: String, enum: InventoryStatus, default: "available", index: true },
    donationId: { type: String, required: true, unique: true },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

InventorySchema.index({ status: 1, location: 1, expiryDate: 1 });

export const Inventory =
  (mongoose.models.Inventory as Model<IInventory>) ||
  mongoose.model<IInventory>("Inventory", InventorySchema);
export default Inventory;
