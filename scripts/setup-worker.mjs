import { spawnSync } from "node:child_process"; const win = process.platform === "win32", run = (c, a) => { const r = spawnSync(c, a, { stdio: "inherit" }); if (r.status) process.exit(1); };
run(win ? "python" : "python3", ["-m", "venv", ".venv"]); run(win ? ".venv\\Scripts\\python.exe" : ".venv/bin/python", ["-m", "pip", "install", "-r", "worker/requirements.txt"]);
