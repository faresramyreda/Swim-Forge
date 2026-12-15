import { and, eq } from "drizzle-orm"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, notFound, route } from "@/lib/api"; import { resolveShare } from "@/lib/data";
export const POST = route({ public: true, body: z.object({ author: z.string().trim().min(2, "Enter your name.").max(60), body: z.string().trim().max(1500), approve: z.boolean().optional() }), limit: ["coach-comment", 60, 3600] }, async ({ params, body }) => {
  const l = await resolveShare(params.token!, "coach"); if (!l?.scope || !l.targetId) throw notFound(); if (!body.body && !body.approve) throw new ApiError(422, "Write a comment first.", { body: "Write a comment first." });
  await db.transaction(async (tx) => {
    if (body.approve) { if (l.scope !== "plan") throw notFound(); const r = await tx.update(s.trainingPlan).set({ lockedAt: new Date(), approvedBy: body.author, approvedAt: new Date() }).where(and(eq(s.trainingPlan.id, l.targetId!), eq(s.trainingPlan.active, true))).returning(); if (!r.length) throw new ApiError(409, "The swimmer has replaced this plan. Ask for a new link."); }
    await tx.insert(s.coachComment).values({ userId: l.userId, shareId: l.id, author: body.author, scope: l.scope!, targetId: l.targetId!, body: body.body || "Approved and locked this plan." });
  });
});
