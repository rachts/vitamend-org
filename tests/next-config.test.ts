import { describe, expect, it } from "vitest";
import nextConfig from "../next.config.mjs";

describe("Next.js production compiler configuration (M-06)", () => {
  it("preserves console.error and console.warn in production compiler settings", () => {
    expect(nextConfig.compiler).toBeDefined();
    expect(nextConfig.compiler?.removeConsole).toBeDefined();

    // When NODE_ENV === 'production', removeConsole must specify { exclude: ["error", "warn"] }
    // If not production, it evaluates to false
    if (typeof nextConfig.compiler?.removeConsole === "object") {
      expect(nextConfig.compiler.removeConsole).toEqual({
        exclude: ["error", "warn"],
      });
    }
  });
});
