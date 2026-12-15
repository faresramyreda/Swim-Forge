import "@fontsource-variable/hanken-grotesk"; import "@fontsource-variable/familjen-grotesk"; import "./globals.css";
import type { Metadata, Viewport } from "next"; import { cookies } from "next/headers"; import { currentUser } from "@/lib/auth"; import { Toaster } from "@/components/ui";
export const metadata: Metadata = { title: { default: "SWIMFORGE: swim training and video review", template: "%s | SWIMFORGE" }, description: "Plan your training, review your swims frame by frame, and prepare for your next meet." };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#071725" }, { color: "#f2f8fb" }] };
const boot = `(()=>{try{const d=document.documentElement,t=(document.cookie.match(/theme=(\\w+)/)||[])[1];if(t!=="light"&&t!=="dark")d.dataset.theme=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";const z=Intl.DateTimeFormat().resolvedOptions().timeZone;if(z&&!document.cookie.includes("tz="+z)){document.cookie="tz="+z+";path=/;max-age=31536000;samesite=lax"}}catch{}})()`;
export default async function Root({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("theme")?.value, a = (await currentUser())?.profile.accessibility;
  return <html lang="en" data-theme={theme === "dark" ? "dark" : "light"} {...(a?.largeText ? { "data-large": "" } : {})} {...(a?.reduceMotion ? { "data-calm": "" } : {})} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: boot }} /></head><body><a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 btn btn-main">Skip to content</a>{children}<Toaster /></body></html>;
}
