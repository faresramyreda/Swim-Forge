import { and, eq } from "drizzle-orm"; import { db, schema as s } from "@/db"; import { ApiError, notFound, route } from "@/lib/api"; import { ensureEvent } from "@/lib/data"; import { goalForm } from "@/lib/forms"; import { VALID_EVENTS } from "@/lib/format";
export const POST = route({ body: goalForm }, async ({ user, body: { distance, stroke, target, ...g } }) => {
  if (target && (!distance || !stroke || !g.course)) throw new ApiError(422, "Choose an event and pool length for the target time.");
  if (distance && stroke && !VALID_EVENTS[stroke]!.includes(distance)) throw new ApiError(422, "That distance is not raced in this stroke.");
  if (g.meetId && !(await db.query.meet.findFirst({ where: and(eq(s.meet.id, g.meetId), eq(s.meet.userId, user.id)) }))) throw notFound();
  return db.transaction(async (tx) => { const ev = distance && stroke ? await ensureEvent(tx, user.id, distance, stroke) : null; const [r] = await tx.insert(s.goal).values({ ...g, userId: user.id, eventId: ev?.id ?? null, targetMs: target }).returning({ id: s.goal.id }); return r; });
});
