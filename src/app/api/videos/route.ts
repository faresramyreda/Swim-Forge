import { randomUUID } from "node:crypto"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, route } from "@/lib/api"; import { consents, CONSENT_VERSION, isMinor } from "@/lib/auth"; import { needGuardian } from "@/lib/data"; import { day } from "@/lib/forms"; import { MAX_BYTES, signedUpload, VIDEO_TYPES } from "@/lib/storage"; import { clipMeta } from "@/lib/video/schema";
const Body = z.object({ title: z.string().trim().min(1, "Name the clip.").max(80), recordedOn: day, mime: z.string(), size: z.int().positive(), meta: clipMeta, permission: z.literal(true, "Confirm that you have permission to upload this clip."), storage: z.literal(true, "Agree to private storage to continue.") });
export const POST = route({ body: Body, limit: ["upload", 30, 3600] }, async ({ user, body }) => {
  await needGuardian(user); const c = await consents(user.id);
  if (isMinor(user.profile) && !c.video_storage?.granted) throw new ApiError(403, "Your parent or guardian has not approved video storage. They can approve it with a new link from Settings.");
  if (!VIDEO_TYPES[body.mime]) throw new ApiError(422, "Use an MP4, MOV, M4V, WebM, MKV or AVI file."); if (body.size > MAX_BYTES) throw new ApiError(413, `The file is larger than ${Math.round(MAX_BYTES / 1048576)} MB. Trim it, then try again.`);
  const id = randomUUID(), key = `${user.id}/${id}/original.${VIDEO_TYPES[body.mime]}`;
  await db.transaction(async (tx) => {
    if (!c.video_storage?.granted) await tx.insert(s.consentRecord).values({ userId: user.id, kind: "video_storage", granted: true, grantedBy: "Account holder", version: CONSENT_VERSION });
    await tx.insert(s.videoUpload).values({ id, userId: user.id, title: body.title, recordedOn: body.recordedOn, storageKey: key, mime: body.mime, sizeBytes: body.size, meta: body.meta }); await tx.insert(s.videoAnalysis).values({ videoId: id, userId: user.id });
  });
  return { id, upload: await signedUpload(key, body.size, body.mime) };
});
