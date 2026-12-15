import Link from "next/link"; import { redirect } from "next/navigation"; import { AuthForm } from "@/components/auth-form"; import { Narrow } from "@/components/public"; import { currentUser } from "@/lib/auth";
export const metadata = { title: "Create account" };
export default async function Page() { if (await currentUser()) redirect("/dashboard"); return <Narrow title="Create your account" intro={<>Under 18? A parent or guardian will need to approve it. Already have one? <Link className="link" href="/login">Sign in</Link></>}><AuthForm kind="signup" /></Narrow>; }
