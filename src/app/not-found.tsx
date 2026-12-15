import Link from "next/link";
export default function NotFound() { return <main id="main" className="mx-auto max-w-xl px-6 py-24"><h1 className="text-4xl font-semibold">Nothing in this lane</h1><p className="mt-3 text-muted">The page or link does not exist, has expired, or belongs to another account.</p><Link href="/dashboard" className="btn btn-main mt-6">Go to the dashboard</Link></main>; }
