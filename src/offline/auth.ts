import { and, desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { redirect } from "./next";
const KEY = "swimforge-user";
export const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
export const sha = (v: string) => v;                                   // tokens never leave this device
export const hashPassword = async (_: string) => "none", verifyPassword = async (..._: unknown[]) => true;
export const startSession = async (id: string) => localStorage.setItem(KEY, id);
export const endSession = async () => localStorage.removeItem(KEY);
export const currentUser = async () => { const id = localStorage.getItem(KEY); if (!id) return null;
  const [r] = await db.select({ id: s.user.id, email: s.user.email, isDemo: s.user.isDemo, profile: s.swimmerProfile }).from(s.user).innerJoin(s.swimmerProfile, eq(s.swimmerProfile.userId, s.user.id)).where(eq(s.user.id, id)); return r ?? null; };
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
export const requireUser = async () => (await currentUser()) ?? redirect("/");
export const isMinor = (p: { ageBand: string | null }) => p.ageBand !== "18plus";
export const timeZone = async () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export type ConsentKind = (typeof s.consentRecord.kind.enumValues)[number];
export async function consents(userId: string) { const out: Partial<Record<ConsentKind, typeof s.consentRecord.$inferSelect>> = {}; for (const r of await db.select().from(s.consentRecord).where(eq(s.consentRecord.userId, userId)).orderBy(desc(s.consentRecord.createdAt))) out[r.kind] ??= r; return out; }
export const CONSENT_VERSION = "2026-12-offline";
/** The one real profile on this device, if there is one. */
export const ownProfile = async () => (await db.select({ id: s.user.id, name: s.swimmerProfile.displayName }).from(s.user).innerJoin(s.swimmerProfile, eq(s.swimmerProfile.userId, s.user.id)).where(and(eq(s.user.isDemo, false))))[0] ?? null;
export async function createOwn() { const [u] = await db.insert(s.user).values({ email: "this-device", passwordHash: "none" }).returning(); await db.insert(s.swimmerProfile).values({ userId: u!.id }); await db.insert(s.notificationPreference).values({ userId: u!.id }); await db.insert(s.consentRecord).values({ userId: u!.id, kind: "terms", granted: true, grantedBy: "This device", version: CONSENT_VERSION }); return u!.id; }
