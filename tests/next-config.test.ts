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

  it("configures HSTS without preload and CSP Report-Only for staged rollout (M-15)", async () => {
    expect(nextConfig.headers).toBeDefined();
    const headersConfig = await nextConfig.headers!();
    const globalRule = headersConfig.find((r: { source: string }) => r.source === "/:path*");
    expect(globalRule).toBeDefined();
    if (!globalRule) throw new Error("Missing global headers rule");

    const hsts = globalRule.headers.find((h: { key: string }) => h.key === "Strict-Transport-Security");
    expect(hsts).toBeDefined();
    expect(hsts?.value).toBe("max-age=31536000; includeSubDomains");
    expect(hsts?.value).not.toContain("preload");

    const csp = globalRule.headers.find((h: { key: string }) => h.key === "Content-Security-Policy-Report-Only");
    expect(csp).toBeDefined();
    expect(csp?.value).toContain("default-src 'self'");
    expect(csp?.value).toContain("frame-ancestors 'none'");

    // Verify it is NOT enforcing yet
    const enforcingCsp = globalRule.headers.find((h: { key: string }) => h.key === "Content-Security-Policy");
    expect(enforcingCsp).toBeUndefined();

    // Verify X-Frame-Options is DENY
    const xfo = globalRule.headers.find((h: { key: string }) => h.key === "X-Frame-Options");
    expect(xfo).toBeDefined();
    expect(xfo?.value).toBe("DENY");
  });
});
