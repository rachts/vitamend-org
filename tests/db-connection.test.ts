import { beforeEach, describe, expect, it, vi } from "vitest";

const listeners: Record<string, ((...args: unknown[]) => void)[]> = {};

const mockConnection = {
  on: vi.fn((event: string, callback: (...args: unknown[]) => void) => {
    listeners[event] = listeners[event] || [];
    listeners[event].push(callback);
    return mockConnection;
  }),
};

const mockMongoose = {
  connect: vi.fn(),
  connection: mockConnection,
};

vi.mock("mongoose", () => ({
  default: mockMongoose,
}));

vi.mock("server-only", () => ({}));

describe("Database connection configuration and lifecycle (lib/db/index.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset global cache
    if (global.__mongooseCache) {
      global.__mongooseCache.conn = null;
      global.__mongooseCache.promise = null;
    }
  });

  it("configures serverless-safe maxPoolSize = 2 and registers connection listeners", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/vitamend_test";
    const dummyConn = { isConnected: true } as unknown as typeof import("mongoose");
    mockMongoose.connect.mockResolvedValue(dummyConn);

    const { connectMongoose } = await import("@/lib/db");
    const conn = await connectMongoose();

    expect(conn).toBe(dummyConn);
    expect(mockMongoose.connect).toHaveBeenCalledWith(
      "mongodb://localhost:27017/vitamend_test",
      expect.objectContaining({
        maxPoolSize: 2,
        serverSelectionTimeoutMS: 10000,
        bufferCommands: false,
      })
    );

    // Listeners for error and disconnected must be registered
    expect(mockConnection.on).toHaveBeenCalledWith("error", expect.any(Function));
    expect(mockConnection.on).toHaveBeenCalledWith("disconnected", expect.any(Function));
  });

  it("clears cached.promise on connection error to allow subsequent retry", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/vitamend_test";
    const dummyConn = { isConnected: true } as unknown as typeof import("mongoose");
    mockMongoose.connect.mockResolvedValue(dummyConn);

    const { connectMongoose } = await import("@/lib/db");
    await connectMongoose();

    // Trigger error listener
    const errorListeners = listeners["error"] || [];
    expect(errorListeners.length).toBeGreaterThan(0);
    errorListeners[0](new Error("MongoNetworkError: connection lost"));

    expect(global.__mongooseCache?.promise).toBeNull();
  });

  it("clears cached.promise on disconnect event", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/vitamend_test";
    const dummyConn = { isConnected: true } as unknown as typeof import("mongoose");
    mockMongoose.connect.mockResolvedValue(dummyConn);

    const { connectMongoose } = await import("@/lib/db");
    await connectMongoose();

    // Trigger disconnected listener
    const disconnectListeners = listeners["disconnected"] || [];
    expect(disconnectListeners.length).toBeGreaterThan(0);
    disconnectListeners[0]();

    expect(global.__mongooseCache?.promise).toBeNull();
  });
});
