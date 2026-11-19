import mongoose from "mongoose";
import "server-only";

const MONGODB_URI = process.env.MONGODB_URI;

declare global {
  var __mongooseCache:
    | { conn: typeof import("mongoose") | null; promise: Promise<typeof import("mongoose")> | null }
    | undefined;
}

const cached = global.__mongooseCache ?? (global.__mongooseCache = { conn: null, promise: null });

let listenersRegistered = false;

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  // Clear cached.promise on connection error or disconnection so future calls
  // initiate a new connection promise if needed.
  // We leave cached.conn handling conservative (Mongoose manages auto-reconnection
  // underneath without needing immediate nulling, preventing race conditions during
  // momentary transient reconnects).
  mongoose.connection.on("error", (err) => {
    console.warn("MongoDB connection error:", err);
    cached.promise = null;
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected");
    cached.promise = null;
  });
}

export async function connectMongoose() {
  if (!MONGODB_URI) {
    throw new Error("Please define the MONGODB_URI environment variable inside .env.local");
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    registerConnectionListeners();

    const opts = {
      bufferCommands: false,
      dbName: process.env.MONGODB_DB_NAME || "vitamend",
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 2,
    };

    cached.promise = mongoose.connect(MONGODB_URI, opts);
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }

  return cached.conn;
}

export default connectMongoose;
