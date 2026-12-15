import { eq } from "drizzle-orm"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, route } from "@/lib/api"; import { endSession, verifyPassword } from "@/lib/auth"; import { removeVideo } from "@/lib/data"; import { signedRead } from "@/lib/storage"; import { offline } from "@/lib/platform";
export const GET = route({ limit: ["export", 10, 3600] }, async ({ user }) => {
  const tables = { events: s.event, meets: s.meet, times: s.personalBest, goals: s.goal, plans: s.trainingPlan, sessions: s.trainingSession, planAdjustments: s.planAdjustment, workoutLogs: s.workoutLog, checkIns: s.dailyCheckIn, weeklyReviews: s.weeklyReview, videos: s.videoUpload, analyses: s.videoAnalysis, techniquePriorities: s.techniquePriority, coachComments: s.coachComment, consents: s.consentRecord, chat: s.chatMessage };
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString(), email: user.email, profile: user.profile };
  for (const [k, t] of Object.entries(tables)) out[k] = await db.select().from(t).where(eq(t.userId, user.id));
  if (!offline) out.videoDownloads = await Promise.all((out.videos as { title: string; storageKey: string }[]).map(async (v) => ({ title: v.title, url: new URL(await signedRead(v.storageKey, 86400), process.env.APP_URL ?? "http://localhost:3000").toString(), note: "This link works for at least one day." })));
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json", "content-disposition": "attachment; filename=swimforge-export.json", "cache-control": "no-store" } });
});
export const DELETE = route({ body: z.object({ password: z.string() }), limit: ["delete-account", 10, 900] }, async ({ user, body }) => {
  const [u] = await db.select().from(s.user).where(eq(s.user.id, user.id)); if (!u!.isDemo && !(await verifyPassword(body.password, u!.passwordHash))) throw new ApiError(401, "That password is not right.", { password: "That password is not right." });
  await db.transaction(async (tx) => { for (const v of await tx.select().from(s.videoUpload).where(eq(s.videoUpload.userId, user.id))) await removeVideo(tx, v); await tx.delete(s.user).where(eq(s.user.id, user.id)); }); await endSession();
});
