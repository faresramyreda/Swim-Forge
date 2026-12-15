import { defineConfig } from "@playwright/test"; import { rmSync } from "node:fs";
// Runs against the built app with its own throwaway database and storage. Run "npm run build" first.
if (!process.env.TEST_WORKER_INDEX && !process.env.PW_KEEP) rmSync(".data/test", { recursive: true, force: true }); process.env.PW_KEEP = "1";
export default defineConfig({ testDir: "tests/e2e", timeout: 90_000, workers: 1, retries: 0, reporter: "list", use: { baseURL: "http://localhost:3100", timezoneId: "Asia/Dubai", launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {} },
  webServer: { command: "node scripts/dev.mjs --prod", url: "http://localhost:3100/api/health", timeout: 60_000, gracefulShutdown: { signal: "SIGTERM", timeout: 8000 }, env: { PORT: "3100", APP_URL: "http://localhost:3100", LOCAL_DB_PORT: "5561", LOCAL_DB_DIR: "./.data/test/pg", STORAGE_DIR: `${process.cwd()}/.data/test/storage`, DATABASE_URL: "", AI_API_KEY: "" } } });
