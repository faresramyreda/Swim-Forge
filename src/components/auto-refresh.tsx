"use client";
import { useRouter } from "next/navigation"; import { useEffect } from "react";
export function AutoRefresh() { const r = useRouter(); useEffect(() => { const h = setInterval(() => document.visibilityState === "visible" && r.refresh(), 2500); return () => clearInterval(h); }, [r]); return null; }
