import { and, eq } from "drizzle-orm"; import { db, schema as s } from "@/db"; import { ApiError, notFound, route, uuid } from "@/lib/api"; import { removeVideo } from "@/lib/data"; import { looksLikeVideo, objectInfo } from "@/lib/storage";
export const POST = route({}, async ({ user, params }) => {
  const own = and(eq(s.videoUpload.id, uuid(params.id)), eq(s.videoUpload.userId, user.id)), [v] = await db.select().from(s.videoUpload).where(own); if (!v) throw notFound(); if (v.status !== "pending") return;
  const o = await objectInfo(v.storageKey); if (!o || o.size !== v.sizeBytes) throw new ApiError(422, "The upload did not finish. Try again.");
  if (!looksLikeVideo(o.head)) { await db.transaction((tx) => removeVideo(tx, v)); throw new ApiError(422, "That file is not a video this app can read."); }
  await db.transaction(async (tx) => { const r = await tx.update(s.videoUpload).set({ status: "queued" }).where(and(own, eq(s.videoUpload.status, "pending"))).returning(); if (r.length) await tx.insert(s.job).values({ userId: user.id, videoId: v.id, kind: "process" }); });
});
