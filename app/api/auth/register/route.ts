import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import connectMongoose from "@/lib/db";
import { User } from "@/models/User";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeEmail, normalizeUserRole } from "@/lib/auth-policy";
import { Resend } from "resend";
import { auth } from "@/auth";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const DUMMY_HASH = "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export async function POST(req: NextRequest) {
  try {
    const limit = await rateLimit(req, 5, 1);
    if (!limit.allowed) return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });

    const session = await auth();
    const isAdmin = session?.user?.role === "admin";

    const allowedRoles = isAdmin
      ? (["donor", "recipient", "ngo", "volunteer", "admin", "Donate Medicines", "Receive Medicines"] as const)
      : (["donor", "recipient", "Donate Medicines", "Receive Medicines"] as const);

    const payload = z.object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(254),
      password: z.string().min(8).max(128),
      role: z.enum(allowedRoles).optional(),
      phone: z.string().trim().max(30).optional(),
      address: z.string().trim().max(300).optional(),
    }).parse(await req.json());

    await connectMongoose();
    const { name, password, role, phone, address } = payload;
    const email = normalizeEmail(payload.email);

    const genericResponse = {
      success: true,
      message: "If an account with that email does not exist, a verification email has been sent. Please check your inbox.",
      data: { email },
    };

    const userExists = await User.findOne({ email });
    if (userExists) {
      await bcrypt.compare(password, DUMMY_HASH);
      if (process.env.ENABLE_REGISTER_EMAIL !== "false" && resend) {
        const baseUrl = process.env.NEXTAUTH_URL || "https://vitamend.in";
        // Non-blocking fire-and-forget notification: does not mutate resetPasswordToken
        void resend.emails.send({
          from: "VitaMend <security@vitamend.org>",
          to: email,
          subject: "VitaMend Account Registration Notice",
          html: `
            <div style="font-family: sans-serif; padding: 24px; color: #1C1A14; background-color: #F5F2EC;">
              <div style="max-width: 560px; margin: 0 auto; background: #ffffff; padding: 24px; border-radius: 8px; border: 1px solid #D8D2C4;">
                <h2 style="color: #2C3320; margin-bottom: 16px;">Account Registration Notice</h2>
                <p style="font-size: 14px; line-height: 1.6; color: #5C5545;">
                  An attempt was made to register a VitaMend account with this email address, but an account already exists.
                </p>
                <p style="font-size: 14px; line-height: 1.6; color: #5C5545;">
                  If you forgot your password, you can reset it by visiting <a href="${baseUrl}/auth/forgot-password" style="color: #2C3320; font-weight: 500;">Forgot Password</a>.
                </p>
                <p style="font-size: 12px; color: #8C8270; margin-top: 16px;">
                  If you did not make this request, you can safely ignore this email.
                </p>
              </div>
            </div>
          `,
        }).catch((err) => {
          console.error("Failed to dispatch registration notice email:", err);
        });
      }
      return NextResponse.json(genericResponse, { status: 201 });
    }

    // Operational volunteer, NGO and administrator accounts require trusted provisioning.
    const normalizedRole = normalizeUserRole(role || "donor");

    await User.create({
      name,
      email,
      password,
      role: normalizedRole,
      phone,
      address,
    });

    if (process.env.ENABLE_REGISTER_EMAIL !== "false" && resend) {
      // Non-blocking fire-and-forget welcome email
      void resend.emails.send({
        from: "VitaMend <welcome@vitamend.org>",
        to: email,
        subject: "Welcome to VitaMend",
        html: `<p>Welcome to VitaMend. Your account has been registered.</p>`,
      }).catch((err) => {
        console.error("Failed to dispatch welcome email:", err);
      });
    }

    // Byte-identical response to eliminate account enumeration oracle
    return NextResponse.json(genericResponse, { status: 201 });
  } catch (error: unknown) {
    const invalid = error instanceof z.ZodError || error instanceof SyntaxError;
    return NextResponse.json(
      { success: false, message: invalid ? "Invalid registration details" : "Failed to register account" },
      { status: invalid ? 400 : 500 }
    );
  }
}
