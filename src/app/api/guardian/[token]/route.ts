import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { notFound, route } from "@/lib/api"; import { CONSENT_VERSION } from "@/lib/auth"; import { resolveShare } from "@/lib/data";
const Body = z.object({ name: z.string().trim().min(2, "Enter your full name.").max(80), relationship: z.string().trim().min(2, "Enter your relationship to the swimmer.").max(40), adult: z.literal(true, "Confirm that you are the swimmer's parent or legal guardian."), account: z.literal(true, "Approve the account to continue."), video: z.boolean(), ai: z.boolean() });
export const POST = route({ public: true, body: Body, limit: ["guardian-approve", 20, 3600] }, async ({ body, params }) => {
  const link = await resolveShare(params.token!, "guardian"); if (!link) throw notFound();
  const grantedBy = `${body.name} (${body.relationship})`, base = { userId: link.userId, grantedBy, version: CONSENT_VERSION };
  await db.transaction(async (tx) => {
    await tx.insert(s.consentRecord).values([{ ...base, kind: "guardian", granted: true }, { ...base, kind: "video_storage", granted: body.video }, { ...base, kind: "ai_processing", granted: body.ai }]);
    await tx.update(s.shareLink).set({ revokedAt: new Date() }).where(eq(s.shareLink.id, link.id));
  });
});
