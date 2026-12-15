import { and, eq } from "drizzle-orm"; import { db, schema as s } from "@/db"; import { ApiError, notFound, route, uuid } from "@/lib/api"; import { ensureEvent } from "@/lib/data"; import { meetForm } from "@/lib/forms"; import { VALID_EVENTS } from "@/lib/format";
export const PUT = route({ body: meetForm }, async ({ user, params, body: { events, ...m } }) => db.transaction(async (tx) => {
  const [row] = await tx.update(s.meet).set(m).where(and(eq(s.meet.id, uuid(params.id)), eq(s.meet.userId, user.id))).returning(); if (!row) throw notFound();
  await tx.delete(s.meetEvent).where(eq(s.meetEvent.meetId, row.id));
  for (const e of events) { if (!VALID_EVENTS[e.stroke]!.includes(e.distance)) throw new ApiError(422, "One of the events is not raced in that stroke."); const ev = await ensureEvent(tx, user.id, e.distance, e.stroke); await tx.insert(s.meetEvent).values({ meetId: row.id, eventId: ev.id, targetMs: e.target }).onConflictDoNothing(); }
}));
export const DELETE = route({}, async ({ user, params }) => { const r = await db.delete(s.meet).where(and(eq(s.meet.id, uuid(params.id)), eq(s.meet.userId, user.id))).returning(); if (!r.length) throw notFound(); });
