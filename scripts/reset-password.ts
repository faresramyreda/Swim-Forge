// There is no email service, so an administrator resets a password: npm run reset-password -- swimmer@example.com
import { eq } from "drizzle-orm"; import { db, sql, schema as s } from "../src/db"; import { hashPassword, newToken } from "../src/lib/auth";
const email = process.argv[2]?.toLowerCase(); if (!email) throw new Error("Give an email address");
const pw = newToken().slice(0, 16), r = await db.update(s.user).set({ passwordHash: await hashPassword(pw) }).where(eq(s.user.email, email)).returning();
if (r.length) { await db.delete(s.authSession).where(eq(s.authSession.userId, r[0]!.id)); console.log(`New password for ${email}: ${pw}\nAll devices were signed out.`); } else console.log("No account has that email.");
await sql.end();
