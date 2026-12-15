"use client";
export default function Err({ reset }: { reset: () => void }) { return <div className="py-16"><h1 className="text-3xl font-semibold">This page did not load</h1><p className="mt-2 text-muted">Your data is safe. Try again, and reload the browser if it keeps happening.</p><button className="btn btn-main mt-5" onClick={reset}>Try again</button></div>; }
