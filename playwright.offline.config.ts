import { defineConfig } from "@playwright/test";
export default defineConfig({ testDir: "tests/offline", workers: 1, reporter: "list" });
