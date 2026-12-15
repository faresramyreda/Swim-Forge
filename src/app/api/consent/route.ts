import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, route } from "@/lib/api"; import { CONSENT_VERSION, isMinor } from "@/lib/auth";
export const POST = route({ body: z.object({ kind: z.enum(["ai_processing", "model_training", "video_storage"]), granted: z.boolean() }) }, async ({ user, body }) => {
  // Anyone may withdraw. For a minor, only the guardian's link can grant.
  if (body.granted && isMinor(user.profile)) throw new ApiError(403, "Only a parent or guardian can turn this on. Send them a new approval link.");
  await db.insert(s.consentRecord).values({ userId: user.id, ...body, grantedBy: "Account holder", version: CONSENT_VERSION });
});
