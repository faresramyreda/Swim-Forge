import { and, eq, inArray } from "drizzle-orm"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, notFound, route, uuid } from "@/lib/api"; import { applyChange } from "@/lib/plan/adapt"; import { buildSession, type Phase } from "@/lib/plan/generate";
export const POST = route({ body: z.object({ accept: z.boolean() }) }, async ({ user, params, body }) => db.transaction(async (tx) => {
  const [a] = await tx.select().from(s.planAdjustment).where(and(eq(s.planAdjustment.id, uuid(params.id)), eq(s.planAdjustment.userId, user.id), eq(s.planAdjustment.status, "proposed"))).for("update"); if (!a) throw notFound();
  if (body.accept) {
    const [plan] = await tx.select().from(s.trainingPlan).where(eq(s.trainingPlan.id, a.planId));
    if (plan?.lockedAt) throw new ApiError(409, "This plan is locked. Talk to your coach, then unlock it to accept the change.");
    const rows = a.changes.length ? await tx.select({ x: s.trainingSession, phase: s.trainingWeek.phase }).from(s.trainingSession).innerJoin(s.trainingWeek, eq(s.trainingWeek.id, s.trainingSession.weekId)).where(and(eq(s.trainingSession.userId, user.id), eq(s.trainingSession.status, "planned"), inArray(s.trainingSession.id, a.changes.map((c) => c.sessionId)))) : [];
    for (const { x, phase } of rows) {
      const c = a.changes.find((y) => y.sessionId === x.id)!, p = user.profile;
      const base = c.swapTo ? buildSession(c.swapTo, x.date, phase as Phase, x.minutes, x.distanceM, { today: x.date, ageBand: p.ageBand!, level: p.level!, strokes: p.strokes, weeklySessions: 1, sessionMinutes: x.minutes, sessionDistanceM: x.distanceM, availableDays: [], restDays: [], hasPool: true, hasGym: !!p.hasGym, equipment: p.equipment, meet: null, priorities: [], paused: false }, 0) : x;
      const n = applyChange({ ...base }, c.factor);
      await tx.update(s.trainingSession).set({ template: n.template, title: n.title, purpose: n.purpose, why: n.why, focus: n.focus, effort: n.effort, blocks: n.blocks, minutes: n.minutes, distanceM: n.distanceM, adjustedNote: a.reason }).where(eq(s.trainingSession.id, x.id));
    }
  }
  await tx.update(s.planAdjustment).set({ status: body.accept ? "accepted" : "dismissed" }).where(eq(s.planAdjustment.id, a.id));
}));
