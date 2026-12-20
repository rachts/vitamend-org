import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(), findOne: vi.fn(), create: vi.fn(), limit: vi.fn(), auth: vi.fn(), nextAuth: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db", () => ({ default: mocks.connect }));
vi.mock("@/models/User", () => ({ User: { findOne: mocks.findOne, create: mocks.create } }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.limit, checkRateLimit: mocks.limit }));
vi.mock("next-auth", () => ({ default: mocks.nextAuth }));
vi.mock("next-auth/providers/credentials", () => ({ default: (options: unknown) => options }));

import { POST as register } from "@/app/api/auth/register/route";
import { POST as reset } from "@/app/api/auth/reset-password/route";
import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { POST as login } from "@/app/api/auth/login/route";

const request = (path: string, payload: unknown) => new NextRequest(`https://vitamend.in/api/auth/${path}`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
});

let cachedAuthorize: ((credentials: Record<string, unknown>, req: Request) => Promise<unknown>) | undefined;
async function getAuthorize(): Promise<(credentials: Record<string, unknown>, req: Request) => Promise<unknown>> {
  if (!cachedAuthorize) {
    mocks.nextAuth.mockReturnValue({});
    await import("@/lib/auth");
    cachedAuthorize = mocks.nextAuth.mock.calls[0][0].providers[0].authorize;
  }
  return cachedAuthorize!;
}

describe("authentication routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.limit.mockResolvedValue({ allowed: true });
    mocks.findOne.mockResolvedValue(null);
    mocks.create.mockImplementation(async (data) => ({ ...data, _id: { toString: () => "user-1" } }));
  });

  it("rejects public privileged roles before any database write", async () => {
    for (const role of ["admin", "volunteer", "Volunteer", "ngo"]) {
      const response = await register(request("register", { name: "Donor", email: "donor@example.com", password: "password8", role }));
      expect(response.status).toBe(400);
    }
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("normalizes the email and maps an allowed public role", async () => {
    const response = await register(request("register", { name: "Donor", email: " DONOR@Example.COM ", password: "password8", role: "Receive Medicines" }));
    expect(response.status).toBe(201);
    expect(mocks.findOne).toHaveBeenCalledWith({ email: "donor@example.com" });
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ email: "donor@example.com", role: "recipient" }));
  });

  it("enforces eight-character registration and reset passwords", async () => {
    expect((await register(request("register", { name: "Donor", email: "donor@example.com", password: "1234567" }))).status).toBe(400);
    expect((await reset(request("reset-password", { token: "a".repeat(64), newPassword: "1234567" }))).status).toBe(400);
    expect((await reset(request("reset-password", { token: {}, newPassword: "password8" }))).status).toBe(400);
    expect((await reset(request("reset-password", { token: "a".repeat(64), newPassword: "a".repeat(129) }))).status).toBe(400);
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("hashes the reset token and clears single-use reset state", async () => {
    const user = { password: "old", resetPasswordToken: "old", resetPasswordExpires: new Date(), save: vi.fn() };
    mocks.findOne.mockResolvedValue(user);
    const response = await reset(request("reset-password", { token: "a".repeat(64), newPassword: "password8" }));
    expect(response.status).toBe(200);
    expect(mocks.findOne.mock.calls[0][0].resetPasswordToken).toMatch(/^[a-f0-9]{64}$/);
    expect(mocks.findOne.mock.calls[0][0].resetPasswordToken).not.toBe("a".repeat(64));
    expect(user).toMatchObject({ password: "password8", resetPasswordToken: undefined, resetPasswordExpires: undefined });
    expect(user.save).toHaveBeenCalledOnce();
  });

  it("generates and stores a SHA-256 hashed reset token on forgot-password request", async () => {
    const user = { email: "donor@example.com", save: vi.fn(), resetPasswordToken: "", resetPasswordExpires: null };
    mocks.findOne.mockResolvedValue(user);
    const response = await forgotPassword(request("forgot-password", { email: "donor@example.com" }));
    expect(response.status).toBe(200);
    expect(user.save).toHaveBeenCalledOnce();
    expect(user.resetPasswordToken).toMatch(/^[a-f0-9]{64}$/);
    expect(user.resetPasswordExpires).toBeInstanceOf(Date);
  });

  it("blocks registration on rate-limit denial and keeps deprecated login closed", async () => {
    mocks.limit.mockResolvedValue({ allowed: false });
    expect((await register(request("register", {}))).status).toBe(429);
    expect(mocks.connect).not.toHaveBeenCalled();
    expect((await login()).status).toBe(410);
  });

  it("normalizes credentials and does not hit the database when login is limited", async () => {
    const authorize = await getAuthorize();
    const user = { _id: { toString: () => "user-1" }, email: "donor@example.com", role: "ngo", name: "Donor", matchPassword: vi.fn().mockResolvedValue(true) };
    mocks.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(user) });
    expect(await authorize({ email: " DONOR@Example.COM ", password: "password8" }, request("callback/credentials", {}))).toMatchObject({ id: "user-1", role: "ngo" });
    expect(mocks.findOne).toHaveBeenCalledWith({ email: "donor@example.com" });
    mocks.findOne.mockClear();
    mocks.limit.mockResolvedValue({ allowed: false });
    expect(await authorize({ email: "donor@example.com", password: "password8" }, request("callback/credentials", {}))).toBeNull();
    expect(mocks.findOne).not.toHaveBeenCalled();
    expect(await authorize({ email: {}, password: "password8" }, request("callback/credentials", {}))).toBeNull();
  });

  it("returns generic 201 response when user already exists without leaking existence or credentials", async () => {
    const existingUser = {
      _id: "existing-1",
      email: "existing@example.com",
      role: "admin",
      name: "Existing Admin",
      resetPasswordToken: "existing-token-hash",
      save: vi.fn(),
    };
    mocks.findOne.mockResolvedValue(existingUser);
    const compareSpy = vi.spyOn(bcrypt, "compare");

    const response = await register(
      request("register", {
        name: "Test User",
        email: "existing@example.com",
        password: "password8",
      })
    );

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.message).toBe(
      "If an account with that email does not exist, a verification email has been sent. Please check your inbox."
    );
    expect(body.data).toEqual({ email: "existing@example.com" });
    expect(body.data.id).toBeUndefined();
    expect(body.data.role).toBeUndefined();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(existingUser.save).not.toHaveBeenCalled();
    expect(existingUser.resetPasswordToken).toBe("existing-token-hash");
    expect(compareSpy).toHaveBeenCalledWith("password8", expect.any(String));
  });

  it("returns byte-identical responses for existing vs new email registrations", async () => {
    const existingUser = {
      _id: "existing-1",
      email: "same@example.com",
      role: "donor",
      name: "Same User",
      save: vi.fn(),
    };
    mocks.findOne.mockResolvedValueOnce(existingUser);
    const existingRes = await register(
      request("register", {
        name: "Same User",
        email: "same@example.com",
        password: "password8",
      })
    );

    mocks.findOne.mockResolvedValueOnce(null);
    const newRes = await register(
      request("register", {
        name: "Same User",
        email: "same@example.com",
        password: "password8",
      })
    );

    expect(existingRes.status).toBe(201);
    expect(newRes.status).toBe(201);
    const existingJson = await existingRes.json();
    const newJson = await newRes.json();
    expect(existingJson).toEqual(newJson);
  });

  it("invokes bcrypt.compare on authorize() when user does not exist to equalize timing", async () => {
    const authorize = await getAuthorize();
    const compareSpy = vi.spyOn(bcrypt, "compare");

    mocks.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(null) });
    const result = await authorize(
      { email: "nonexistent@example.com", password: "password8" },
      request("callback/credentials", {})
    );

    expect(result).toBeNull();
    expect(compareSpy).toHaveBeenCalledWith("password8", expect.any(String));
  });

  it("prevents auto-signin as existing user when registering with existing email", async () => {
    const authorize = await getAuthorize();

    const existingUser = {
      _id: { toString: () => "existing-1" },
      email: "victim@example.com",
      role: "admin",
      name: "Victim Admin",
      matchPassword: vi.fn().mockResolvedValue(false), // attacker's guessed password does not match
    };
    mocks.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(existingUser) });

    const authResult = await authorize(
      { email: "victim@example.com", password: "attacker-password-123" },
      request("callback/credentials", {})
    );
    expect(authResult).toBeNull();
  });

  it("rejects login and runs dummy bcrypt compare when user has deletedAt set (M-16b)", async () => {
    const authorize = await getAuthorize();
    const compareSpy = vi.spyOn(bcrypt, "compare");

    const deletedUser = {
      _id: { toString: () => "deleted-user-1" },
      email: "deleted@example.com",
      role: "donor",
      deletedAt: new Date(),
    };
    mocks.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(deletedUser) });

    const authResult = await authorize(
      { email: "deleted@example.com", password: "some-password" },
      request("callback/credentials", {})
    );

    expect(authResult).toBeNull();
    expect(compareSpy).toHaveBeenCalledWith("some-password", expect.any(String));
  });
});
