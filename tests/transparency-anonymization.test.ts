import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({ default: vi.fn() }));

import { formatTransparencyRecord, isAggregateLocation } from "@/lib/transparency";
import { metadata } from "@/app/(public)/transparency/[id]/page";

describe("M-12 Transparency Anonymization & Privacy", () => {
  const sampleMedicine = {
    _id: "673f1a2b3c4d5e6f7a8b9c0d",
    name: "Amoxicillin 500mg",
    dosage: "500mg",
    batchNumber: "BTH-9982",
    expiryDate: new Date("2028-06-30T00:00:00.000Z"),
    manufacturer: "Sun Pharma",
    status: "approved",
    donorId: "donor-user-123",
    donorName: "Ramesh Sharma",
    donorAddress: "Flat 402, Lotus Apartments, MG Road, Indiranagar, Bengaluru 560038",
    location: "Flat 402, Lotus Apartments, MG Road, Indiranagar, Bengaluru 560038",
  };

  describe("formatTransparencyRecord payloads", () => {
    it("anonymizes donorName and scrubs street-level location for anonymous caller", () => {
      const payload = formatTransparencyRecord(sampleMedicine, null);
      expect(payload.donorName).toBe("Anonymous Donor");
      expect(payload.location).toBeNull();
      expect(payload).toMatchInlineSnapshot(`
        {
          "batchNumber": "BTH-9982",
          "donorName": "Anonymous Donor",
          "dosage": "500mg",
          "expiryDate": "2028-06-30T00:00:00.000Z",
          "id": "673f1a2b3c4d5e6f7a8b9c0d",
          "location": null,
          "manufacturer": "Sun Pharma",
          "medicineName": "Amoxicillin 500mg",
          "status": "approved",
        }
      `);
    });

    it("permits coarse aggregate location for anonymous caller", () => {
      const coarseMedicine = {
        ...sampleMedicine,
        location: "Bengaluru, Karnataka",
      };
      const payload = formatTransparencyRecord(coarseMedicine, null);
      expect(payload.donorName).toBe("Anonymous Donor");
      expect(payload.location).toBe("Bengaluru, Karnataka");
    });

    it("preserves full donorName and location for owner caller", () => {
      const ownerCaller = { id: "donor-user-123", role: "donor" };
      const payload = formatTransparencyRecord(sampleMedicine, ownerCaller);
      expect(payload.donorName).toBe("Ramesh Sharma");
      expect(payload.location).toBe("Flat 402, Lotus Apartments, MG Road, Indiranagar, Bengaluru 560038");
      expect(payload).toMatchInlineSnapshot(`
        {
          "batchNumber": "BTH-9982",
          "donorName": "Ramesh Sharma",
          "dosage": "500mg",
          "expiryDate": "2028-06-30T00:00:00.000Z",
          "id": "673f1a2b3c4d5e6f7a8b9c0d",
          "location": "Flat 402, Lotus Apartments, MG Road, Indiranagar, Bengaluru 560038",
          "manufacturer": "Sun Pharma",
          "medicineName": "Amoxicillin 500mg",
          "status": "approved",
        }
      `);
    });

    it("preserves full donorName and location for admin caller", () => {
      const adminCaller = { id: "admin-user-999", role: "admin" };
      const payload = formatTransparencyRecord(sampleMedicine, adminCaller);
      expect(payload.donorName).toBe("Ramesh Sharma");
      expect(payload.location).toBe("Flat 402, Lotus Apartments, MG Road, Indiranagar, Bengaluru 560038");
      expect(payload).toMatchInlineSnapshot(`
        {
          "batchNumber": "BTH-9982",
          "donorName": "Ramesh Sharma",
          "dosage": "500mg",
          "expiryDate": "2028-06-30T00:00:00.000Z",
          "id": "673f1a2b3c4d5e6f7a8b9c0d",
          "location": "Flat 402, Lotus Apartments, MG Road, Indiranagar, Bengaluru 560038",
          "manufacturer": "Sun Pharma",
          "medicineName": "Amoxicillin 500mg",
          "status": "approved",
        }
      `);
    });
  });

  describe("location granularity helper", () => {
    it("correctly identifies street addresses as non-aggregate", () => {
      expect(isAggregateLocation("123 Main Street")).toBe(false);
      expect(isAggregateLocation("Flat 3B, Sunshine Apts")).toBe(false);
      expect(isAggregateLocation("Plot 42, Sector 18")).toBe(false);
      expect(isAggregateLocation("New Delhi 110001")).toBe(false);
    });

    it("correctly identifies city/state names as aggregate", () => {
      expect(isAggregateLocation("Delhi")).toBe(true);
      expect(isAggregateLocation("Mumbai, Maharashtra")).toBe(true);
      expect(isAggregateLocation("Kolkata, West Bengal")).toBe(true);
    });
  });

  describe("search engine indexing prevention", () => {
    it("exports metadata with robots noindex on /transparency/[id]", () => {
      expect(metadata).toBeDefined();
      expect(metadata.robots).toEqual({ index: false, follow: false });
    });
  });
});
