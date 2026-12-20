import type { NextAuthConfig } from "next-auth";
import { normalizeUserRole, safeCallbackUrl } from "@/lib/auth-policy";

export const authConfig = {
  trustHost: true,
  pages: {
    signIn: "/auth/signin",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = typeof user.id === "string" ? user.id : undefined;
        token.role = normalizeUserRole(user.role);
        token.tokenVersion = typeof (user as { tokenVersion?: number }).tokenVersion === "number"
          ? (user as { tokenVersion?: number }).tokenVersion
          : 0;
        // Session lifetime: 8 hours (28,800 seconds) for privileged roles (admin, volunteer)
        if (token.role === "admin" || token.role === "volunteer") {
          token.exp = Math.floor(Date.now() / 1000) + 8 * 60 * 60;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = typeof token.id === "string" ? token.id : "";
        session.user.role = normalizeUserRole(token.role);
        (session.user as { tokenVersion?: number }).tokenVersion = typeof token.tokenVersion === "number"
          ? token.tokenVersion
          : 0;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      return new URL(safeCallbackUrl(url, baseUrl), baseUrl).toString();
    },
  },
  providers: [],
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET,
} satisfies NextAuthConfig;
