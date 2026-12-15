import { redirect } from "next/navigation"; import { Shell } from "@/components/shell"; import { requireUser } from "@/lib/auth";
export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: React.ReactNode }) { const u = await requireUser(); if (!u.profile.onboardedAt) redirect("/onboarding"); return <Shell name={u.profile.displayName} demo={u.isDemo}>{children}</Shell>; }
