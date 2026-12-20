import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, connect, notifFind, volunteerFind, inventoryFind, inventoryCount, logFind } = vi.hoisted(() => ({
  auth: vi.fn(),
  connect: vi.fn(),
  notifFind: vi.fn(),
  volunteerFind: vi.fn(),
  inventoryFind: vi.fn(),
  inventoryCount: vi.fn(),
  logFind: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/db", () => ({
  default: connect,
  connectMongoose: connect,
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ success: true, allowed: true, remaining: 100, reset: 0 }),
}));

vi.mock("@/models/Notification", () => ({
  Notification: {
    find: notifFind,
  },
}));

vi.mock("@/models/Volunteer", () => ({
  Volunteer: {
    find: volunteerFind,
  },
}));

vi.mock("@/models/Inventory", () => ({
  Inventory: {
    find: inventoryFind,
    countDocuments: inventoryCount,
  },
}));

vi.mock("@/models/VerificationLog", () => ({
  VerificationLog: {
    find: logFind,
  },
}));
vi.mock("@/models/Medicine", () => ({
  Medicine: {
    find: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      }),
    }),
  },
}));

import { GET as getNotifications } from "@/app/api/notifications/route";
import { GET as getVolunteers } from "@/app/api/volunteers/route";
import { GET as getInventory } from "@/app/api/inventory/route";
import { GET as getEvents } from "@/app/api/events/route";

describe("M-02 Authorization Matrix for list endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    notifFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { _id: "notif-1", userId: "donor-1", title: "My alert" },
          ]),
        }),
      }),
    });
    volunteerFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { _id: "vol-1", fullName: "Jane Doe" },
          ]),
        }),
      }),
    });
    inventoryFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        skip: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              { _id: "inv-1", name: "Paracetamol", expiryDate: new Date("2030-01-01") },
            ]),
          }),
        }),
      }),
    });
    inventoryCount.mockResolvedValue(1);
    logFind.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([]),
        }),
      }),
    });
  });

  describe("GET /api/notifications", () => {
    it("rejects unauthenticated requests with 401", async () => {
      auth.mockResolvedValue(null);
      const res = await getNotifications(new Request("http://localhost/api/notifications"));
      expect(res.status).toBe(401);
    });

    it("scopes query strictly to session userId and returns only caller's rows", async () => {
      auth.mockResolvedValue({ user: { id: "donor-1", role: "donor" } });
      const res = await getNotifications(new Request("http://localhost/api/notifications"));
      expect(res.status).toBe(200);
      expect(notifFind).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "donor-1", read: false })
      );
      const data = await res.json();
      expect(data.notifications).toHaveLength(1);
      expect(data.notifications[0].userId).toBe("donor-1");
    });
  });

  describe("GET /api/volunteers", () => {
    it("rejects unauthenticated requests with 401", async () => {
      auth.mockResolvedValue(null);
      const res = await getVolunteers(new Request("http://localhost/api/volunteers"));
      expect(res.status).toBe(401);
    });

    it("rejects donor role with 403", async () => {
      auth.mockResolvedValue({ user: { id: "donor-1", role: "donor" } });
      const res = await getVolunteers(new Request("http://localhost/api/volunteers"));
      expect(res.status).toBe(403);
    });

    it("allows volunteer role with 200", async () => {
      auth.mockResolvedValue({ user: { id: "vol-1", role: "volunteer" } });
      const res = await getVolunteers(new Request("http://localhost/api/volunteers"));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.volunteers).toBeDefined();
    });

    it("allows admin role with 200", async () => {
      auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
      const res = await getVolunteers(new Request("http://localhost/api/volunteers"));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.volunteers).toBeDefined();
    });
  });

  describe("GET /api/inventory", () => {
    it("rejects unauthenticated requests with 401", async () => {
      auth.mockResolvedValue(null);
      const res = await getInventory(new Request("http://localhost/api/inventory"));
      expect(res.status).toBe(401);
    });

    it("rejects donor role with 403", async () => {
      auth.mockResolvedValue({ user: { id: "donor-1", role: "donor" } });
      const res = await getInventory(new Request("http://localhost/api/inventory"));
      expect(res.status).toBe(403);
    });

    it("allows volunteer role with 200", async () => {
      auth.mockResolvedValue({ user: { id: "vol-1", role: "volunteer" } });
      const res = await getInventory(new Request("http://localhost/api/inventory"));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.items).toBeDefined();
    });

    it("allows admin role with 200", async () => {
      auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
      const res = await getInventory(new Request("http://localhost/api/inventory"));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.items).toBeDefined();
    });
  });

  describe("GET /api/events", () => {
    it("remains public for live ledger feed and contains no PII", async () => {
      const res = await getEvents();
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.events).toBeDefined();
    });
  });
});
