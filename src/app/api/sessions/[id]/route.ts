import { and, eq } from "drizzle-orm"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, notFound, route, uuid } from "@/lib/api"; import { timeZone } from "@/lib/auth"; import { refreshProposals } from "@/lib/data"; import { todayIn } from "@/lib/format";
const Body = z.object({ status: z.enum(["completed", "missed", "planned"]), minutes: z.int().min(1).max(300).nullable().optional(), distanceM: z.int().min(0).max(20000).nullable().optional(), effort: z.int().min(1).max(10).nullable().optional(), note: z.string().trim().max(500).optional() });
export const POST = route({ body: Body }, async ({ user, params, body }) => {
  const today = todayIn(await timeZone());
  await db.transaction(async (tx) => {
    const [x] = await tx.select().from(s.trainingSession).where(and(eq(s.trainingSession.id, uuid(params.id)), eq(s.trainingSession.userId, user.id))); if (!x) throw notFound();
    if (x.date > today && body.status === "completed") throw new ApiError(422, "This session is in the future. Log it once you have done it.");
    await tx.update(s.trainingSession).set({ status: body.status }).where(eq(s.trainingSession.id, x.id)); await tx.delete(s.workoutLog).where(eq(s.workoutLog.sessionId, x.id));
    if (body.status !== "planned") await tx.insert(s.workoutLog).values({ userId: user.id, sessionId: x.id, date: x.date, kind: x.kind, status: body.status, minutes: body.status === "completed" ? body.minutes ?? null : null, distanceM: body.status === "completed" ? body.distanceM ?? null : null, effort: body.status === "completed" ? body.effort ?? null : null, note: body.note || null });
  });
  await refreshProposals(user.id, today);
});
