/** Stand-ins for the small part of Next.js that the pages use. Routes live in the address after the # sign. */
import { createContext, useContext, type AnchorHTMLAttributes } from "react";
import { goTo } from "./platform";
export class Redirect extends Error { constructor(public to: string) { super("redirect"); } }
export class NotFound extends Error {}
export const redirect = (to: string): never => { throw new Redirect(to); }, notFound = (): never => { throw new NotFound(); };
export const RouterContext = createContext<{ path: string; refresh: () => void }>({ path: "/", refresh: () => {} });
export const usePathname = () => useContext(RouterContext).path;
const push = (u: string) => goTo(u);
export const useRouter = () => { const { refresh } = useContext(RouterContext); return { push, replace: push, refresh }; };
export default function Link({ href, scroll: _s, prefetch: _p, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; scroll?: boolean; prefetch?: boolean }) { return <a href={`#${href}`} {...p} />; }
export const NextResponse = { json: (d: unknown, i?: ResponseInit) => Response.json(d, i) };
export const randomUUID = () => crypto.randomUUID();
export const cookies = async () => ({ get: () => undefined });
