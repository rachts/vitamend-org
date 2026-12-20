import { describe, expect, it } from "vitest";
import { donationSchema, parseDonationExpiry, packagingImageSchema, hasMinimumShelfLife, MIN_SHELF_LIFE_DAYS } from "../lib/donation-contract";

describe("donation payload contract", () => {
  it("accepts month-only expiry without inventing a printed day", () => {
    expect(parseDonationExpiry("02/2028")?.toISOString()).toBe("2028-02-29T23:59:59.999Z");
    expect(parseDonationExpiry("2030-01-01T00:00:00.000Z")?.toISOString()).toBe("2030-01-01T00:00:00.000Z");
  });
  it.each(["", "13/2030", "02/0000", "2030-02-30", "not a date"])("rejects invalid expiry %s", (value) => {
    expect(parseDonationExpiry(value)).toBeNull();
  });
  it("requires expiry and quantity, never supplying fake defaults", () => {
    expect(donationSchema.safeParse({ medicineName: "Medicine" }).success).toBe(false);
  });
  it("retains contact, condition, brand and notes", () => {
    const data = { medicineName: "Medicine", quantity: 2, expiryDate: "12/2030", brand: "Brand", category: "Tablet", condition: "Unopened/Sealed", notes: "Pickup note", donorName: "Donor", donorEmail: "donor@example.com", donorPhone: "123", donorAddress: "Pickup" };
    expect(donationSchema.parse(data)).toEqual(data);
  });
  it("bounds packaging and validates its declared type", () => {
    expect(packagingImageSchema.safeParse({ data: "/9j/AA==", mimeType: "image/jpeg" }).success).toBe(true);
    expect(packagingImageSchema.safeParse({ data: "/9j/AA==", mimeType: "image/png" }).success).toBe(false);
    expect(packagingImageSchema.safeParse({ data: "A".repeat(800_000), mimeType: "image/jpeg" }).success).toBe(false);
  });

  describe("60-day minimum shelf life enforcement", () => {
    const fixedNow = new Date("2026-06-01T00:00:00.000Z");

    it("exports MIN_SHELF_LIFE_DAYS as 60", () => {
      expect(MIN_SHELF_LIFE_DAYS).toBe(60);
    });

    it("passes when expiry is 61 days out", () => {
      // June 1 to August 1 is 61 days (30 in June + 31 in July)
      expect(hasMinimumShelfLife("2026-08-01", fixedNow)).toBe(true);
    });

    it("fails when expiry is 59 days out", () => {
      // June 1 to July 30 is 59 days
      expect(hasMinimumShelfLife("2026-07-30", fixedNow)).toBe(false);
    });

    it("fails when already expired", () => {
      expect(hasMinimumShelfLife("2026-05-15", fixedNow)).toBe(false);
      expect(hasMinimumShelfLife("2020-01-01", fixedNow)).toBe(false);
    });

    it("passes for month-only expiry 3+ months out (e.g. 03/2027)", () => {
      expect(hasMinimumShelfLife("03/2027", fixedNow)).toBe(true);
    });

    it("fails for month-only expiring next month", () => {
      // Relative to June 15, 2026, next month is July 2026 (07/2026 ends July 31 23:59:59 = 46 days away)
      const midMonthNow = new Date("2026-06-15T00:00:00.000Z");
      expect(hasMinimumShelfLife("07/2026", midMonthNow)).toBe(false);
    });

    it("fails for invalid date format", () => {
      expect(hasMinimumShelfLife("invalid-date", fixedNow)).toBe(false);
      expect(hasMinimumShelfLife("", fixedNow)).toBe(false);
      expect(hasMinimumShelfLife("13/2027", fixedNow)).toBe(false);
    });

    it("enforces 60-day minimum shelf life within donationSchema validation", () => {
      const validPayload = {
        medicineName: "Paracetamol",
        quantity: 10,
        expiryDate: "12/2030",
      };
      expect(donationSchema.safeParse(validPayload).success).toBe(true);

      const expiredPayload = {
        medicineName: "Paracetamol",
        quantity: 10,
        expiryDate: "2020-01-01",
      };
      const result = donationSchema.safeParse(expiredPayload);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((i) => i.message.includes("60 days"))).toBe(true);
      }
    });
  });
});
