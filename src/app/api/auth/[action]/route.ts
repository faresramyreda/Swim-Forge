import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, clientIp, notFound, rateLimit, route } from "@/lib/api";
import { CONSENT_VERSION, endSession, hashPassword, startSession, timeZone, verifyPassword } from "@/lib/auth";
import { createDemo } from "@/lib/demo";
import { todayIn } from "@/lib/format";

const Body = z.object({ email: z.email("Enter a valid email address.").max(200).transform((v) => v.trim().toLowerCase()).optional(), password: z.string().min(1, "Enter your password.").max(200).optional(), terms: z.boolean().optional() });
export const POST = route({ public: true, body: Body }, async ({ body, params, req }) => {
  const a = params.action;
  if (a === "logout") { await endSession(); return; }
  await rateLimit(`auth:${a}:${clientIp(req)}`, a === "demo" ? 10 : 30, 600);
  if (a === "demo") { await startSession(await createDemo(todayIn(await timeZone()))); return { next: "/dashboard" }; }
  if (!body.email || !body.password) throw new ApiError(422, "Enter your email and password.");
  if (a === "signup") {
    if (body.password.length < 10) throw new ApiError(422, "Use at least 10 characters.", { password: "Use at least 10 characters." });
    if (!body.terms) throw new ApiError(422, "Confirm that you have read how this app works.", { terms: "Tick this box to continue." });
    const passwordHash = await hashPassword(body.password);
    const id = await db.transaction(async (tx) => {
      const [u] = await tx.insert(s.user).values({ email: body.email!, passwordHash }).onConflictDoNothing().returning();
      if (!u) throw new ApiError(409, "That email already has an account. Sign in instead.", { email: "Already in use." });
      await tx.insert(s.swimmerProfile).values({ userId: u.id }); await tx.insert(s.notificationPreference).values({ userId: u.id });
      await tx.insert(s.consentRecord).values({ userId: u.id, kind: "terms", granted: true, grantedBy: "Account holder", version: CONSENT_VERSION });
      return u.id;
    });
    await startSession(id); return { next: "/onboarding" };
  }
  if (a === "login") {
    await rateLimit(`login:${body.email}`, 10, 900);
    const [u] = await db.select().from(s.user).where(eq(s.user.email, body.email));
    if (!(await verifyPassword(body.password, u?.passwordHash ?? null))) throw new ApiError(401, "That email and password do not match.");
    await startSession(u!.id); return { next: "/dashboard" };
  }
  throw notFound();
});
