import { and, eq } from "drizzle-orm"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { notFound, route } from "@/lib/api"; import { createShare, needGuardian } from "@/lib/data";
export const POST = route({ body: z.object({ scope: z.enum(["plan", "report"]), targetId: z.uuid(), label: z.string().trim().max(60).optional() }), limit: ["share", 30, 3600] }, async ({ user, body }) => {
  await needGuardian(user); const own = body.scope === "plan" ? await db.query.trainingPlan.findFirst({ where: and(eq(s.trainingPlan.id, body.targetId), eq(s.trainingPlan.userId, user.id)) }) : await db.query.videoUpload.findFirst({ where: and(eq(s.videoUpload.id, body.targetId), eq(s.videoUpload.userId, user.id)) });
  if (!own) throw notFound(); return createShare(user.id, { kind: "coach", ...body, days: 30 });
});
