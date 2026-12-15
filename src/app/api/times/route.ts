import { db, schema as s } from "@/db"; import { ApiError, route } from "@/lib/api"; import { ensureEvent } from "@/lib/data"; import { timeEntry, checkTime } from "@/lib/forms";
export const POST = route({ body: timeEntry }, async ({ user, body }) => {
  const err = checkTime(body); if (err) throw new ApiError(422, err, { time: err });
  return db.transaction(async (tx) => { const e = await ensureEvent(tx, user.id, body.distance, body.stroke);
    const [r] = await tx.insert(s.personalBest).values({ userId: user.id, eventId: e.id, course: body.course, timeMs: body.time, swumOn: body.swumOn, splitsMs: body.splits ?? null, meetName: body.meetName || null }).returning({ id: s.personalBest.id }); return r; });
});
