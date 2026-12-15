import { and, eq } from "drizzle-orm"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { route } from "@/lib/api"; import { isMinor, timeZone } from "@/lib/auth"; import { refreshProposals } from "@/lib/data"; import { todayIn } from "@/lib/format"; import { SYMPTOMS, symptomAdvice } from "@/lib/safety";
const scale = z.int("Choose a number.").min(1).max(5);
const Body = z.object({ completed: z.enum(["yes", "partly", "no", "rest"], "Say how today went."), sessionKind: z.enum(["pool", "dryland", "other"]).nullable(), minutes: z.int().min(1).max(300).nullable(), effort: z.int().min(1).max(10).nullable(), energy: scale, sleep: scale, symptoms: z.array(z.enum(Object.keys(SYMPTOMS) as [string, ...string[]])), note: z.string().trim().max(500).optional() });
export const POST = route({ body: Body }, async ({ user, body }) => {
  const date = todayIn(await timeZone()), row = { ...body, note: body.note || null, userId: user.id, date };
  await db.transaction(async (tx) => {
    await tx.insert(s.dailyCheckIn).values(row).onConflictDoUpdate({ target: [s.dailyCheckIn.userId, s.dailyCheckIn.date], set: row });
    const [x] = body.sessionKind && body.sessionKind !== "other" ? await tx.select({ x: s.trainingSession }).from(s.trainingSession).innerJoin(s.trainingWeek, eq(s.trainingWeek.id, s.trainingSession.weekId)).innerJoin(s.trainingPlan, eq(s.trainingPlan.id, s.trainingWeek.planId)).where(and(eq(s.trainingSession.userId, user.id), eq(s.trainingSession.date, date), eq(s.trainingSession.kind, body.sessionKind), eq(s.trainingPlan.active, true))) : [];
    // A check-in also logs today's matching session, so nobody has to enter it twice.
    if (x && x.x.status === "planned" && (body.completed === "yes" || body.completed === "partly")) {
      await tx.update(s.trainingSession).set({ status: "completed" }).where(eq(s.trainingSession.id, x.x.id));
      await tx.insert(s.workoutLog).values({ userId: user.id, sessionId: x.x.id, date, kind: x.x.kind, status: "completed", minutes: body.minutes, effort: body.effort, note: body.completed === "partly" ? "Partly completed" : null }).onConflictDoNothing();
    } else if (!x && body.minutes && (body.completed === "yes" || body.completed === "partly")) {
      await tx.delete(s.workoutLog).where(and(eq(s.workoutLog.userId, user.id), eq(s.workoutLog.date, date), eq(s.workoutLog.note, "From check-in")));
      await tx.insert(s.workoutLog).values({ userId: user.id, date, kind: body.sessionKind ?? "other", status: "completed", minutes: body.minutes, effort: body.effort, note: "From check-in" });
    }
    if (body.symptoms.length) await tx.update(s.swimmerProfile).set({ trainingPausedAt: new Date(), pauseReason: body.symptoms.join(",") }).where(eq(s.swimmerProfile.userId, user.id));
  });
  if (body.symptoms.length) return { paused: true, advice: symptomAdvice(body.symptoms, isMinor(user.profile)) };
  await refreshProposals(user.id, date); return { paused: false };
});
