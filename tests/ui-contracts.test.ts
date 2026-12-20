import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const layoutSource = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
const signupSource = readFileSync(new URL("../app/(public)/auth/signup/page.tsx", import.meta.url), "utf8");
const preflightSource = readFileSync(new URL("../app/(public)/preflight/page.tsx", import.meta.url), "utf8");

describe("UI & metadata contracts", () => {
  it("uses Indian charitable dispensary terminology across root metadata", () => {
    expect(layoutSource).not.toMatch(/verified clinics/i);
    expect(layoutSource).not.toMatch(/community clinic/i);
    expect(layoutSource).toContain("vitamend.org@gmail.com");
  });

  it("aligns public signup roles with /api/auth/register (donor and recipient only)", () => {
    expect(signupSource).toContain('value="donor"');
    expect(signupSource).toContain('value="recipient"');
    expect(signupSource).not.toContain('value="ngo"');
    expect(signupSource).not.toContain("I represent an NGO");
  });

  it("handles /api/preflight warning and degraded statuses in preflight UI", () => {
    expect(preflightSource).toContain('case "warning":');
    expect(preflightSource).toContain('"DEGRADED"');
  });
});
