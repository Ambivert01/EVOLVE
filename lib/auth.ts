// lib/auth.ts
//
// Auth.js v5 ("next-auth@beta"). Config pattern verified against the
// installed package's own type definitions. JWT session strategy is
// used deliberately — no database adapter, consistent with the rest of
// EVOLVE's "no persistent DB for the 48h MVP" architecture.
//
// Scope note: "repo" grants read (and write) access to public AND
// private repos, which is what lets a user analyze a private side
// project. EVOLVE never writes to GitHub in this MVP (no PR creation
// yet), so if you only plan to demo on public repos, narrow this to
// "public_repo" — it reads better in front of security-minded judges.

import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";

declare module "next-auth" {
  interface Session {
    accessToken?: string;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    accessToken?: string;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    GitHub({
      authorization: { params: { scope: "read:user repo" } },
    }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async jwt({ token, account }) {
      if (account?.access_token) {
        token.accessToken = account.access_token;
      }
      return token;
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken;
      return session;
    },
  },
});
