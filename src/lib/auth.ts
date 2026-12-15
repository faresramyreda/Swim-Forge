import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, desc, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, schema as s } from "@/db";

const scrypt = promisify(_scrypt) as (p: string, salt: Buffer, n: number, o: object) => Promise<Buffer>;
const P = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
export const COOKIE = "sf_session";
const LIFE = 30 * 86_400_000;
export const sha = (v: string) => createHash("sha256").update(v).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export async function hashPassword(pw: string) { const salt = randomBytes(16); return `${salt.toString("base64url")}.${(await scrypt(pw, salt, 64, P)).toString("base64url")}`; }
export async function verifyPassword(pw: string, stored: string | null) {
  // Always do the work, so a missing account takes as long as a wrong password.
  const [salt, hash] = (stored ?? `${"A".repeat(22)}.${"A".repeat(86)}`).split(".") as [string, string];
  const a = await scrypt(pw, Buffer.from(salt, "base64url"), 64, P), b = Buffer.from(hash, "base64url");
  return a.length === b.length && timingSafeEqual(a, b) && stored !== null;
}
export async function startSession(userId: string) {
  const token = newToken(), expiresAt = new Date(Date.now() + LIFE);
  await db.insert(s.authSession).values({ tokenHash: sha(token), userId, expiresAt });
  await db.delete(s.authSession).where(lt(s.authSession.expiresAt, new Date()));
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: (process.env.APP_URL ?? "").startsWith("https"), path: "/", expires: expiresAt });
}
export async function endSession() { const c = await cookies(), t = c.get(COOKIE)?.value; if (t) await db.delete(s.authSession).where(eq(s.authSession.tokenHash, sha(t))); c.delete(COOKIE); }

export const currentUser = cache(async () => {
  const t = (await cookies()).get(COOKIE)?.value; if (!t) return null;
  const [row] = await db.select({ id: s.user.id, email: s.user.email, isDemo: s.user.isDemo, profile: s.swimmerProfile }).from(s.authSession)
    .innerJoin(s.user, eq(s.user.id, s.authSession.userId)).innerJoin(s.swimmerProfile, eq(s.swimmerProfile.userId, s.user.id))
    .where(and(eq(s.authSession.tokenHash, sha(t)), gt(s.authSession.expiresAt, new Date())));
  return row ?? null;
});
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
export const requireUser = cache(async () => (await currentUser()) ?? redirect("/login"));
export const isMinor = (p: { ageBand: string | null }) => p.ageBand !== "18plus";
export const timeZone = cache(async () => (await cookies()).get("tz")?.value ?? "UTC");

export type ConsentKind = (typeof s.consentRecord.kind.enumValues)[number];
export async function consents(userId: string): Promise<Partial<Record<ConsentKind, { granted: boolean; grantedBy: string; createdAt: Date }>>> {
  const rows = await db.select().from(s.consentRecord).where(eq(s.consentRecord.userId, userId)).orderBy(desc(s.consentRecord.createdAt));
  const out: Partial<Record<ConsentKind, (typeof rows)[number]>> = {}; for (const r of rows) out[r.kind] ??= r; return out;
}
export const CONSENT_VERSION = "2026-12";
