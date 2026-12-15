import { and, eq } from "drizzle-orm"; import { db, schema as s } from "@/db"; import { ApiError, notFound, route, uuid } from "@/lib/api"; import { reportFor, video } from "@/lib/data";
export const POST = route({}, async ({ user, params }) => {
  const v = await video(user.id, uuid(params.id)); if (!v?.analysis) throw notFound(); if (!v.analysis.auto) throw new ApiError(409, "Wait until processing finishes.");
  const r = reportFor(v); if (!r.metrics.some((m) => m.value != null) && !r.observations.length) throw new ApiError(422, "Mark at least one pair of events or answer one technique point first.");
  await db.transaction(async (tx) => {
    await tx.update(s.videoAnalysis).set({ reportedAt: new Date() }).where(eq(s.videoAnalysis.id, v.analysis!.id)); await tx.delete(s.techniquePriority).where(and(eq(s.techniquePriority.analysisId, v.analysis!.id), eq(s.techniquePriority.status, "active")));
    if (r.priorities.length) await tx.insert(s.techniquePriority).values(r.priorities.map((p) => ({ userId: user.id, analysisId: v.analysis!.id, title: p.title, cue: p.cue, drillKey: p.drill?.key ?? null })));
  });
});
