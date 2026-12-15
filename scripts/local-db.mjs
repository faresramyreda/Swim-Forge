// A real PostgreSQL server in .data/pg, for development and tests. No install needed.
import EmbeddedPostgres from "embedded-postgres"; import { existsSync } from "node:fs";
export async function startDb(dir = "./.data/pg", port = 5544) {
  const pg = new EmbeddedPostgres({ databaseDir: dir, port, user: "swim", password: "swim", persistent: true, createPostgresUser: process.getuid?.() === 0, initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {}, onError: () => {} });
  if (!existsSync(`${dir}/PG_VERSION`)) await pg.initialise();
  await pg.start(); try { await pg.createDatabase("swimforge"); } catch {}
  return { url: `postgres://swim:swim@127.0.0.1:${port}/swimforge`, stop: () => pg.stop() };
}
