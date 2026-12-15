import { Onboarding } from "@/components/onboarding"; import { events } from "@/lib/data"; import { requireUser } from "@/lib/auth"; import { Logo } from "@/components/shell";
export const metadata = { title: "Set up your profile" }; export const dynamic = "force-dynamic";
export default async function Page() { const u = await requireUser(); return <><header className="mx-auto max-w-2xl px-4 py-5"><Logo /></header><main id="main" className="mx-auto max-w-2xl px-4 pb-20 pt-4"><Onboarding profile={u.profile} events={await events(u.id)} /></main></>; }
