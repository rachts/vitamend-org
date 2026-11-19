import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import connectMongoose from "@/lib/db";
import { User } from "@/models/User";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeEmail, normalizeUserRole } from "@/lib/auth-policy";
import { Resend } from "resend";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const DUMMY_HASH = "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export async function POST(req: NextRequest) {
  try {
    const limit = await rateLimit(req, 5, 1);
    if (!limit.allowed) return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
    const payload = z.object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(254),
      password: z.string().min(8).max(128),
      role: z.enum(["donor", "recipient", "ngo", "Donate Medicines", "Receive Medicines"]).optional(),
      phone: z.string().trim().max(30).optional(),
      address: z.string().trim().max(300).optional(),
    }).parse(await req.json());
    await connectMongoose();
    const { name, password, role, phone, address } = payload;
    const email = normalizeEmail(payload.email);

    const userExists = await User.findOne({ email });
    if (userExists) {
      await bcrypt.compare(password, DUMMY_HASH);
      if (process.env.ENABLE_REGISTER_EMAIL !== "false" && resend) {
        try {
          const resetToken = crypto.randomBytes(32).toString("hex");
          userExists.resetPasswordToken = crypto.createHash("sha256").update(resetToken).digest("hex");
          userExists.resetPasswordExpires = new Date(Date.now() + 3600000); // 1 hour
          await userExists.save();

          const baseUrl = process.env.NEXTAUTH_URL || "https://vitamend.in";
          const resetLink = `${baseUrl}/auth/reset-password?token=${resetToken}`;

          await resend.emails.send({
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
                    If you forgot your password, you can reset it using the link below:
                  </p>
                  <div style="margin: 24px 0;">
                    <a href="${resetLink}" style="display: inline-block; background-color: #2C3320; color: #ffffff; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-size: 14px; font-weight: 500;">
                      Reset Password
                    </a>
                  </div>
                  <p style="font-size: 12px; color: #8C8270;">
                    If you did not make this request, you can safely ignore this email.
                  </p>
                </div>
              </div>
            `,
          });
        } catch (emailErr) {
          console.error("Failed to dispatch registration notice email:", emailErr);
        }
      }
      return NextResponse.json(
        {
          success: true,
          message: "If an account with that email does not exist, a verification email has been sent. Please check your inbox.",
          data: { email },
        },
        { status: 201 }
      );
    }

    // Operational volunteer and administrator accounts require trusted provisioning.
    const normalizedRole = normalizeUserRole(role || "donor");

    const user = await User.create({
      name,
      email,
      password,
      role: normalizedRole,
      phone,
      address,
    });

    return NextResponse.json(
      {
        success: true,
        message: "User registered successfully",
        data: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const invalid = error instanceof z.ZodError || error instanceof SyntaxError;
    return NextResponse.json(
      { success: false, message: invalid ? "Invalid registration details" : "Failed to register account" },
      { status: invalid ? 400 : 500 }
    );
  }
}
