import { createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, open, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { AwsClient } from "aws4fetch";

/**
 * Private object storage behind signed, time-limited URLs.
 * STORAGE_DRIVER=local keeps files on disk and signs links to /api/storage. STORAGE_DRIVER=s3 works with any S3-compatible bucket.
 */
export const driver = process.env.STORAGE_DRIVER === "s3" ? "s3" : "local";
export const MAX_BYTES = Number(process.env.MAX_UPLOAD_MB ?? 1024) * 1024 * 1024;
const root = path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? "./.data/storage");
const secret = () => { const v = process.env.APP_SECRET; if (!v || v.length < 32) throw new Error("APP_SECRET must be at least 32 characters"); return v; };
const KEY = /^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9._-]+$/;
const file = (key: string) => { if (!KEY.test(key) || key.includes("..")) throw new Error("Bad storage key"); return path.join(/*turbopackIgnore: true*/ root, key); };
const sign = (op: string, key: string, exp: number, size: number) => createHmac("sha256", secret()).update(`${op}\n${key}\n${exp}\n${size}`).digest("base64url");

const s3 = () => new AwsClient({ accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!, region: process.env.S3_REGION ?? "auto", service: "s3" });
const s3Url = (key: string) => `${process.env.S3_ENDPOINT!.replace(/\/$/, "")}/${process.env.S3_BUCKET}/${key}`;
async function presign(method: "GET" | "PUT", key: string, seconds: number, headers: Record<string, string> = {}) {
  const u = new URL(s3Url(key)); u.searchParams.set("X-Amz-Expires", String(seconds));
  return (await s3().sign(u.toString(), { method, headers, aws: { signQuery: true, allHeaders: true } })).url;
}

export async function signedUpload(key: string, size: number, mime: string) {
  if (driver === "s3") return { url: await presign("PUT", key, 3600, { "content-type": mime }), headers: { "content-type": mime } };
  const exp = Date.now() + 3600_000;
  return { url: `/api/storage?op=put&key=${encodeURIComponent(key)}&exp=${exp}&size=${size}&sig=${sign("put", key, exp, size)}`, headers: { "content-type": mime } };
}
export async function signedRead(key: string, seconds = 3600) {
  if (driver === "s3") return presign("GET", key, seconds);
  // Round the expiry so a page refresh reuses the browser's cached copy.
  const step = seconds * 1000, exp = Math.ceil(Date.now() / step) * step + step;
  return `/api/storage?op=get&key=${encodeURIComponent(key)}&exp=${exp}&size=0&sig=${sign("get", key, exp, 0)}`;
}
export function checkSigned(u: URL, op: "get" | "put") {
  const p = u.searchParams, key = p.get("key") ?? "", exp = Number(p.get("exp")), size = Number(p.get("size"));
  const a = Buffer.from(p.get("sig") ?? ""), b = Buffer.from(sign(op, key, exp, size));
  return p.get("op") === op && a.length === b.length && timingSafeEqual(a, b) && exp > Date.now() && KEY.test(key) ? { key, size } : null;
}
export async function putLocal(key: string, body: ReadableStream<Uint8Array>, size: number) {
  const f = file(key), tmp = `${f}.part`; await mkdir(path.dirname(f), { recursive: true });
  const h = await open(tmp, "w"); let n = 0;
  try { for await (const c of Readable.fromWeb(body as never)) { n += c.length; if (n > size) throw new Error("Upload is larger than declared"); await h.write(c); } if (n !== size) throw new Error("Upload ended early"); }
  catch (e) { await h.close(); await rm(tmp, { force: true }); throw e; }
  await h.close(); await rename(tmp, f);
}
export async function readLocal(key: string, range: string | null, type: string) {
  const f = file(key), { size } = await stat(f), m = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  let a = 0, b = size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { a = Number(m[1]); if (m[2]) b = Math.min(b, Number(m[2])); } else a = Math.max(0, size - Number(m[2])); if (a > b) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } }); }
  const body = Readable.toWeb(createReadStream(f, { start: a, end: b })) as ReadableStream;
  return new Response(body, { status: m ? 206 : 200, headers: { "Content-Type": type, "Content-Length": String(b - a + 1), "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", ...(m ? { "Content-Range": `bytes ${a}-${b}/${size}` } : {}) } });
}
export async function objectInfo(key: string): Promise<{ size: number; head: Buffer } | null> {
  if (driver === "s3") {
    const r = await s3().fetch(s3Url(key), { headers: { range: "bytes=0-31" } }); if (!r.ok) return null;
    return { size: Number(/\/(\d+)$/.exec(r.headers.get("content-range") ?? "")?.[1] ?? r.headers.get("content-length")), head: Buffer.from(await r.arrayBuffer()) };
  }
  try { const h = await open(file(key)); const head = Buffer.alloc(32); await h.read(head, 0, 32, 0); const { size } = await h.stat(); await h.close(); return { size, head }; } catch { return null; }
}
export async function readAll(key: string): Promise<Buffer> {
  if (driver === "s3") { const r = await s3().fetch(s3Url(key)); if (!r.ok) throw new Error(`Storage returned ${r.status}`); return Buffer.from(await r.arrayBuffer()); }
  const h = await open(file(key)); try { return await h.readFile(); } finally { await h.close(); }
}
export async function writeObject(key: string, data: Buffer, mime: string) {
  if (driver === "s3") { const r = await s3().fetch(s3Url(key), { method: "PUT", body: new Uint8Array(data), headers: { "content-type": mime } }); if (!r.ok) throw new Error(`Storage returned ${r.status}`); return; }
  const f = file(key); await mkdir(path.dirname(f), { recursive: true }); const h = await open(f, "w"); await h.writeFile(data); await h.close();
}
/** Container signatures. The worker still decodes the file before anything trusts it. */
export function looksLikeVideo(h: Buffer) {
  return h.subarray(4, 8).toString("latin1") === "ftyp" || h.readUInt32BE(0) === 0x1a45dfa3 || (h.subarray(0, 4).toString("latin1") === "RIFF" && h.subarray(8, 12).toString("latin1") === "AVI ") || ["moov", "mdat", "wide"].includes(h.subarray(4, 8).toString("latin1"));
}
export const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/x-matroska": "mkv", "video/x-msvideo": "avi", "video/x-m4v": "m4v" };
