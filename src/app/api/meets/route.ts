import { db, schema as s } from "@/db"; import { ApiError, route } from "@/lib/api"; import { ensureEvent } from "@/lib/data"; import { meetForm } from "@/lib/forms"; import { VALID_EVENTS } from "@/lib/format";
export const POST = route({ body: meetForm }, async ({ user, body: { events, ...m } }) => db.transaction(async (tx) => {
  const [row] = await tx.insert(s.meet).values({ ...m, userId: user.id }).returning();
  for (const e of events) { if (!VALID_EVENTS[e.stroke]!.includes(e.distance)) throw new ApiError(422, "One of the events is not raced in that stroke."); const ev = await ensureEvent(tx, user.id, e.distance, e.stroke); await tx.insert(s.meetEvent).values({ meetId: row!.id, eventId: ev.id, targetMs: e.target }).onConflictDoNothing(); }
  return { id: row!.id };
}));
