import { and, desc, eq } from "drizzle-orm"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, notFound, route, uuid } from "@/lib/api"; import { video } from "@/lib/data";
const f = z.number().min(0).max(1), Body = z.object({ task: z.enum(["first_movement", "rhythm"]), box: z.object({ x: f, y: f, w: f, h: f }).refine((b) => b.w > 0.02 && b.h > 0.02, "Draw a larger box."), from: z.number().min(0), to: z.number().min(0) });
export const POST = route({ body: Body, limit: ["refine", 60, 600] }, async ({ user, params, body }) => {
  const v = await video(user.id, uuid(params.id)); if (!v?.analysis?.auto) throw notFound(); if (body.to - body.from < 0.3 || body.to - body.from > 60) throw new ApiError(422, "Choose between 0.3 and 60 seconds of video.");
  const [j] = await db.insert(s.job).values({ userId: user.id, videoId: v.id, kind: "refine", payload: body, maxAttempts: 2 }).returning({ id: s.job.id }); return j;
});
export const GET = route({}, async ({ user, params }) => { const [j] = await db.select().from(s.job).where(and(eq(s.job.videoId, uuid(params.id)), eq(s.job.userId, user.id), eq(s.job.kind, "refine"))).orderBy(desc(s.job.createdAt)).limit(1); return { job: j ?? null }; });
