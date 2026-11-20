import { describe, expect, it } from "vitest";
import { assertSafeWriteTarget } from "../scripts/seed-demo";

describe("M-10 script write guards", () => {
  it("refuses mongodb+srv URI unless explicit override is provided", () => {
    const srvUri = "mongodb+srv://admin:secret@cluster0.mongodb.net/vitamend";
    
    // Test assertion throws/exits when remote and no override
    let exitCode: number | undefined;
    const originalExit = process.exit;
    process.exit = ((code?: number) => {
      exitCode = code;
      throw new Error(`process.exit called with ${code}`);
    }) as never;

    try {
      expect(() => assertSafeWriteTarget(srvUri)).toThrow();
      expect(exitCode).toBe(1);
    } finally {
      process.exit = originalExit;
    }
  });

  it("permits localhost URI without override", () => {
    const localUri = "mongodb://localhost:27017/vitamend";
    expect(() => assertSafeWriteTarget(localUri)).not.toThrow();
  });

  it("permits 127.0.0.1 URI without override", () => {
    const localUri = "mongodb://127.0.0.1:27017/vitamend";
    expect(() => assertSafeWriteTarget(localUri)).not.toThrow();
  });
});
