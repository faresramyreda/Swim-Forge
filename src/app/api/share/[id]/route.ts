import { and, eq } from "drizzle-orm"; import { db, schema as s } from "@/db"; import { notFound, route, uuid } from "@/lib/api";
export const DELETE = route({}, async ({ user, params }) => { const r = await db.update(s.shareLink).set({ revokedAt: new Date() }).where(and(eq(s.shareLink.id, uuid(params.id)), eq(s.shareLink.userId, user.id))).returning(); if (!r.length) throw notFound(); });
