import Link from "next/link"; import { redirect } from "next/navigation"; import { AuthForm, DemoButton } from "@/components/auth-form"; import { Narrow } from "@/components/public"; import { currentUser } from "@/lib/auth";
export const metadata = { title: "Sign in" };
export default async function Page() { if (await currentUser()) redirect("/dashboard"); return <Narrow title="Sign in" intro={<>New here? <Link className="link" href="/signup">Create an account</Link></>}><AuthForm kind="login" /><p className="mb-3 mt-10 text-muted">Want to look around first?</p><DemoButton /></Narrow>; }
