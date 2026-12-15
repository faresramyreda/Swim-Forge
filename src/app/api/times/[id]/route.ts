import { and, eq } from "drizzle-orm"; import { db, schema as s } from "@/db"; import { notFound, route, uuid } from "@/lib/api";
export const DELETE = route({}, async ({ user, params }) => { const r = await db.delete(s.personalBest).where(and(eq(s.personalBest.id, uuid(params.id)), eq(s.personalBest.userId, user.id))).returning(); if (!r.length) throw notFound(); });
