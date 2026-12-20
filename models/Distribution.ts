/**
 * SOURCE OF TRUTH: Distribution
 *
 * This model is the authoritative source of truth for all outbound shipments,
 * clinic deliveries, and allocated medicine distributions. Each record tracks
 * the complete audit trail: recipient details, quantity, delivery proof,
 * handler identities, and status transitions (pending -> in_transit -> delivered).
 *
 * When calculating delivered shipment counts (e.g. homepage metrics),
 * always query Distribution with { status: "delivered" } rather than Inventory.
 * Inventory reflects physical warehouse stock and storage location.
 */

import mongoose, { Document, Schema, Model } from "mongoose";

export const DistributionRecipient = ["hospital", "ngo", "community_center", "beneficiary"] as const;
export const DistributionStatus = ["pending", "in_transit", "delivered", "cancelled"] as const;

export interface IDistribution extends Document {
  inventoryId: string;
  recipientType: typeof DistributionRecipient[number];
  recipientId?: string;
  recipientName: string;
  quantity: number;
  status: typeof DistributionStatus[number];
  distributedBy?: string;
  distributedAt?: Date;
  deliveryProof?: string;
  notes?: string;
  isDemo?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DistributionSchema = new Schema<IDistribution>(
  {
    inventoryId: { type: String, required: true, index: true },
    recipientType: { type: String, enum: DistributionRecipient, required: true },
    recipientId: { type: String },
    recipientName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 100000, validate: Number.isInteger },
    status: { type: String, enum: DistributionStatus, default: "pending" },
    distributedBy: { type: String },
    distributedAt: { type: Date },
    deliveryProof: { type: String },
    notes: { type: String },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

export const Distribution = (mongoose.models.Distribution as Model<IDistribution>) || mongoose.model<IDistribution>("Distribution", DistributionSchema);
