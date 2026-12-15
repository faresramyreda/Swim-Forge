"use client";
import { useRouter } from "next/navigation"; import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type ComponentProps, type ReactNode } from "react"; import { AlertTriangle, Check, Info, X } from "lucide-react"; import { goTo, offline, shareUrl } from "@/lib/platform";
export class RequestError extends Error { constructor(m: string, public fields: Record<string, string> = {}, public status = 0) { super(m); } }
export async function api<T = unknown>(url: string, method = "POST", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body === undefined ? {} : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => { throw new RequestError("You seem to be offline. Check your connection and try again."); });
  const j = await r.json().catch(() => ({})); if (!r.ok) { if (r.status === 401 && !url.includes("/auth/") && !url.includes("/account")) goTo("/login"); throw new RequestError(j.error ?? "Something went wrong. Try again.", j.fields, r.status); } return j as T;
}
const bus = new EventTarget(); export const toast = (text: string, bad = false) => bus.dispatchEvent(new CustomEvent("t", { detail: { text, bad } }));
export function Toaster() {
  const [t, set] = useState<{ text: string; bad: boolean } | null>(null);
  useEffect(() => { let h: ReturnType<typeof setTimeout>; const f = (e: Event) => { set((e as CustomEvent).detail); clearTimeout(h); h = setTimeout(() => set(null), 5000); }; bus.addEventListener("t", f); return () => bus.removeEventListener("t", f); }, []);
  return <div aria-live="polite" className="noprint pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center lg:bottom-8">{t && <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-ink px-5 py-3 text-page shadow-lg">{t.bad ? <AlertTriangle size={18} aria-hidden /> : <Check size={18} aria-hidden />}<span>{t.text}</span></div>}</div>;
}
/** Runs a request, shows its errors, and refreshes the page data on success. */
export function useAction() {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState<RequestError | null>(null), [pending, start] = useTransition();
  return { busy: busy || pending, error, clear: () => setError(null), fields: error?.fields ?? {}, async run<T>(fn: () => Promise<T>, o: { done?: string; to?: string | ((r: T) => string); refresh?: boolean } = {}): Promise<T | undefined> {
    setBusy(true); setError(null);
    try { const r = await fn(); if (o.done) toast(o.done); start(() => { if (o.to) router.push(typeof o.to === "function" ? o.to(r) : o.to); if (o.refresh !== false) router.refresh(); }); return r; }
    catch (e) { setError(e instanceof RequestError ? e : new RequestError("Something went wrong. Try again.")); } finally { setBusy(false); }
  } };
}
export function Notice({ tone = "info", title, children, role }: { tone?: "info" | "warn" | "bad" | "good"; title?: string; children?: ReactNode; role?: string }) {
  const c = { info: "border-blue bg-pale", warn: "border-buoy bg-surface", bad: "border-bad bg-surface", good: "border-good bg-surface" }[tone], I = { info: Info, warn: AlertTriangle, bad: AlertTriangle, good: Check }[tone], k = { info: "text-blue", warn: "text-warn", bad: "text-bad", good: "text-good" }[tone];
  return <div role={role} className={`flex gap-3 rounded-xl border-l-4 px-4 py-3 ${c}`}><I size={20} aria-hidden className={`mt-0.5 shrink-0 ${k}`} /><div className="min-w-0">{title && <p className="font-semibold">{title}</p>}{children && <div className="text-[.95rem]">{children}</div>}</div></div>;
}
export const ErrorLine = ({ error }: { error: RequestError | null }) => error ? <Notice tone="bad" role="alert">{error.message}</Notice> : null;
const Ctx = createContext<{ id: string; bad: boolean; desc?: string }>({ id: "", bad: false });
export function Field({ label, hint, error, children, className = "" }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) {
  const id = useId(), d = hint || error ? `${id}-d` : undefined;
  return <div className={className}><label htmlFor={id} className="mb-1 block font-medium">{label}</label><Ctx.Provider value={{ id, bad: !!error, desc: d }}>{children}</Ctx.Provider>{(hint || error) && <p id={d} className={`mt-1 text-sm ${error ? "font-medium text-bad" : "text-muted"}`}>{error ?? hint}</p>}</div>;
}
const useF = () => { const c = useContext(Ctx); return c.id ? { id: c.id, "aria-invalid": c.bad || undefined, "aria-describedby": c.desc } : {}; };
export const Input = ({ className = "", ...p }: ComponentProps<"input">) => <input {...useF()} className={`field ${className}`} {...p} />;
export const Textarea = ({ className = "", ...p }: ComponentProps<"textarea">) => <textarea rows={3} {...useF()} className={`field ${className}`} {...p} />;
export const Select = ({ className = "", options, ...p }: ComponentProps<"select"> & { options: [string | number, string][] }) => <select {...useF()} className={`field ${className}`} {...p}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
export const NumberInput = ({ value, onValue, ...p }: Omit<ComponentProps<"input">, "value" | "onChange"> & { value: number | null | undefined; onValue: (v: number | null) => void }) => <Input type="number" inputMode="decimal" value={value ?? ""} onChange={(e) => onValue(e.target.value === "" ? null : Number(e.target.value))} {...p} />;
/** Real radio buttons or checkboxes, drawn as pills. */
export function Choices<T extends string | number>({ legend, hint, options, value, onChange, multi, error, compact }: { legend: string; hint?: string; options: readonly (readonly [T, string])[]; value: T | null | T[]; onChange: (v: never) => void; multi?: boolean; error?: string; compact?: boolean }) {
  const name = useId(), on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return <fieldset><legend className="mb-1.5 font-medium">{legend}</legend>{hint && <p className="-mt-1 mb-2 text-sm text-muted">{hint}</p>}<div className="flex flex-wrap gap-2">{options.map(([v, l]) => <label key={v} className={`relative flex cursor-pointer items-center rounded-full border-[1.5px] ${compact ? "min-h-10 px-3" : "min-h-11 px-4"} has-focus-visible:outline-3 has-focus-visible:outline-buoy ${on(v) ? "border-blue bg-blue text-onblue" : "border-field bg-surface hover:bg-pale"}`}>
    <input type={multi ? "checkbox" : "radio"} name={name} checked={on(v)} onChange={() => (onChange as (x: unknown) => void)(multi ? (on(v) ? (value as T[]).filter((x) => x !== v) : [...(value as T[]), v]) : v)} className="absolute inset-0 cursor-pointer opacity-0" />{l}</label>)}</div>{error && <p className="mt-1 text-sm font-medium text-bad">{error}</p>}</fieldset>;
}
export const YesNo = ({ legend, hint, value, onChange }: { legend: string; hint?: string; value: boolean | null; onChange: (v: boolean) => void }) => <Choices legend={legend} hint={hint} options={[["yes", "Yes"], ["no", "No"]] as const} value={value === null ? null : value ? "yes" : "no"} onChange={((v: string) => onChange(v === "yes")) as never} />;
export function Scale({ legend, low, high, max, value, onChange, error }: { legend: string; low: string; high: string; max: number; value: number | null; onChange: (v: number) => void; error?: string }) {
  const name = useId();
  return <fieldset><legend className="mb-2 font-medium">{legend}</legend><div className="flex max-w-xl gap-1">{Array.from({ length: max }, (_, i) => i + 1).map((n) => <label key={n} className={`num relative grid min-h-11 min-w-0 flex-1 cursor-pointer place-items-center border-[1.5px] text-lg first:rounded-l-full last:rounded-r-full has-focus-visible:outline-3 has-focus-visible:outline-buoy ${value === n ? "border-blue bg-blue text-onblue" : "border-field bg-surface hover:bg-pale"}`}><input type="radio" name={name} checked={value === n} onChange={() => onChange(n)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${n}${n === 1 ? `, ${low}` : n === max ? `, ${high}` : ""}`} />{n}</label>)}</div><div className="mt-1 flex max-w-xl justify-between text-sm text-muted"><span>{low}</span><span>{high}</span></div>{error && <p className="text-sm font-medium text-bad">{error}</p>}</fieldset>;
}
export const Tick = ({ checked, onChange, children, error }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; error?: string }) => <div><label className="flex cursor-pointer items-start gap-3 py-1"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--blue)]" /><span>{children}</span></label>{error && <p className="text-sm font-medium text-bad">{error}</p>}</div>;
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(); useEffect(() => { const d = ref.current!; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={ref} onClose={onClose} aria-labelledby={id} className="m-auto max-h-[92dvh] w-[min(38rem,calc(100vw-2rem))] overflow-auto rounded-2xl bg-surface p-6 text-ink backdrop:bg-[rgb(4_20_34/.6)]"><div className="mb-4 flex items-start justify-between gap-4"><h2 id={id} className="text-2xl font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="-m-2 grid size-11 place-items-center rounded-full hover:bg-pale"><X size={20} aria-hidden /></button></div>{open && children}</dialog>;
}
/** A button that asks before it deletes. */
export function ConfirmDelete({ url, name, done = "Deleted", to, label = "Delete", detail = "This cannot be undone." }: { url: string; name: string; done?: string; to?: string; label?: string; detail?: string }) {
  const [open, set] = useState(false), a = useAction();
  return <><button className="btn btn-bad btn-sm" onClick={() => set(true)} aria-label={`${label} ${name}`}>{label}</button><Dialog open={open} onClose={() => set(false)} title={`${label} ${name}?`}><p className="mb-5">{detail}</p><ErrorLine error={a.error} /><div className="mt-4 flex gap-3"><button className="btn btn-bad" disabled={a.busy} onClick={async () => { if (await a.run(() => api(url, "DELETE"), { done, to })) set(false); }}>{a.busy ? "Deleting" : label}</button><button className="btn btn-line" onClick={() => set(false)}>Keep it</button></div></Dialog></>;
}
export function ActionButton({ url, method = "POST", body, children, done, className = "btn btn-main", to }: { url: string; method?: string; body?: unknown; children: ReactNode; done?: string; className?: string; to?: string }) {
  const a = useAction(); useEffect(() => { if (a.error) { toast(a.error.message, true); a.clear(); } }, [a]);
  return <button className={className} disabled={a.busy} onClick={() => a.run(() => api(url, method, body), { done, to })}>{children}</button>;
}
export function CopyLink({ path }: { path: string }) {
  const [url, set] = useState(path); useEffect(() => set(shareUrl(path)), [path]);
  if (offline) return <a href={url} className="btn btn-main">Open it on this device</a>;
  return <div className="flex flex-wrap gap-2"><input readOnly value={url} aria-label="Link" onFocus={(e) => e.target.select()} className="field min-w-0 flex-1 text-sm" /><button className="btn btn-main" onClick={() => navigator.clipboard.writeText(url).then(() => toast("Link copied"), () => toast("Select the link and copy it", true))}>Copy link</button></div>;
}
export function ShareWithCoach({ scope, targetId, label = "Share with my coach" }: { scope: "plan" | "report"; targetId: string; label?: string }) {
  const a = useAction(), [open, set] = useState(false), [link, setLink] = useState<string | null>(null);
  return <><button className="btn btn-line" onClick={() => set(true)}>{label}</button><Dialog open={open} onClose={() => { set(false); setLink(null); }} title="Share with your coach"><p className="mb-4">{offline ? "The offline app lives on this device, so open the coach's page here and hand it over. To send it, open the page and save it as a PDF." : <>Anyone with this link can view {scope === "plan" ? "this plan, comment, and approve it" : "this report and its video, and comment"} for 30 days. You can stop sharing in Settings.</>}</p><ErrorLine error={a.error} />{link ? <CopyLink path={link} /> : <button className="btn btn-main" disabled={a.busy} onClick={async () => { const r = await a.run(() => api<{ path: string }>("/api/share", "POST", { scope, targetId }), { refresh: false }); if (r) setLink(r.path); }}>{offline ? "Make the coach's page" : "Create link"}</button>}</Dialog></>;
}
