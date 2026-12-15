// One command for the whole app: database, migrations, video worker and web server. Use "npm start" for the built version.
import { spawn, spawnSync } from "node:child_process"; import { randomBytes } from "node:crypto"; import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f); // values already set in the shell win
const prod = process.argv.includes("--prod"), env = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== "")), win = process.platform === "win32"; mkdirSync(".data", { recursive: true });
if (!env.APP_SECRET) { if (!existsSync(".data/secret")) writeFileSync(".data/secret", randomBytes(32).toString("hex"), { mode: 0o600 }); env.APP_SECRET = readFileSync(".data/secret", "utf8"); }
env.PORT ??= "3000"; env.APP_URL ??= `http://localhost:${env.PORT}`; env.STORAGE_DIR ??= `${process.cwd()}/.data/storage`;
let db; if (!env.DATABASE_URL) { const { startDb } = await import("./local-db.mjs"); db = await startDb(env.LOCAL_DB_DIR ?? "./.data/pg", Number(env.LOCAL_DB_PORT ?? 5544)); env.DATABASE_URL = db.url; }
const m = spawnSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], { env, stdio: "inherit" }); if (m.status) { await db?.stop(); process.exit(1); }
const py = [env.PYTHON, win ? ".venv\\Scripts\\python.exe" : ".venv/bin/python", win ? "python" : "python3"].find((p) => p && spawnSync(p, ["-c", "import cv2, numpy, psycopg, boto3"]).status === 0), ff = spawnSync("ffmpeg", ["-version"]).status === 0;
const kids = []; const go = (cmd, a, o = {}) => { const k = spawn(cmd, a, { env, stdio: "inherit", ...o }); kids.push(k); return k; };
if (py && ff) go(py, ["worker/main.py"]); else console.warn(`\nVideo processing is off: ${!ff ? "FFmpeg is not installed" : "the Python packages are missing (npm run setup:worker)"}. Uploads will wait in the queue. Everything else works.\n`);
const web = go(process.execPath, ["node_modules/next/dist/bin/next", prod ? "start" : "dev", "-p", env.PORT]);
let ending = false; const end = async () => { if (ending) return; ending = true; kids.forEach((k) => k.kill("SIGTERM")); await new Promise((r) => setTimeout(r, 1500)); await db?.stop(); process.exit(0); };
web.on("exit", end); process.on("SIGINT", end); process.on("SIGTERM", end);
