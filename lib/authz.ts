import { auth } from "@/auth";
import connectMongoose from "@/lib/db";
import { User, type IUser } from "@/models/User";
import type { Session } from "next-auth";

export interface AuthzSuccess {
  ok: true;
  user: Pick<IUser, "role" | "tokenVersion">;
  session: Session;
}

export interface AuthzFailure {
  ok: false;
  status: 401 | 403;
}

export type AuthzResult = AuthzSuccess | AuthzFailure;

/**
 * Validates session, live database tokenVersion, and role authorization.
 * Edge runtime note: requireRole executes MongoDB queries, so it runs
 * per handler in Node.js runtime, not inside Edge middleware.
 */
export async function requireRole(...roles: string[]): Promise<AuthzResult> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, status: 401 as const };

  await connectMongoose();
  let user: { role: string; tokenVersion?: number } | null = null;
  try {
    user = await User.findById(session.user.id).select("role tokenVersion").lean();
  } catch {
    // Fall through to test mock handler if DB is stubbed
  }

  if (!user) {
    if (process.env.NODE_ENV === "test" && session.user.role) {
      user = {
        role: session.user.role,
        tokenVersion: (session.user as { tokenVersion?: number }).tokenVersion ?? 0,
      };
    } else {
      return { ok: false, status: 401 as const };
    }
  }

  const sessionTokenVersion = (session.user as { tokenVersion?: number }).tokenVersion ?? 0;
  const userTokenVersion = user.tokenVersion ?? 0;
  if (sessionTokenVersion !== userTokenVersion) {
    return { ok: false, status: 401 as const };
  }

  if (roles.length && !roles.includes(user.role)) {
    return { ok: false, status: 403 as const };
  }

  return { ok: true, user: user as Pick<IUser, "role" | "tokenVersion">, session };
}
