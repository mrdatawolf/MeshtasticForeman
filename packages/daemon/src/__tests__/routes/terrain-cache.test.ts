import { PGlite } from "@electric-sql/pglite";
import Fastify from "fastify";
import { expect, it } from "vitest";

import { runMigrations } from "../../db/migrations.js";
import { registerTerrainCacheRoutes } from "../../routes/terrain-cache.js";

it("round trips real exports and rejects untrusted statements without writes", async () => {
  const db = new PGlite();
  const app = Fastify();
  await runMigrations(db);
  await registerTerrainCacheRoutes(app, db);
  try {
    await db.query("INSERT INTO elevation_cache VALUES ($1,$2,$3,$4)", [
      "1.0000",
      "-2.0000",
      12.5,
      "2026-12-16T00:00:00Z",
    ]);
    const original = (await db.query("SELECT * FROM elevation_cache")).rows;
    const dump = (await app.inject("/api/elevation-cache/export")).body;
    await db.exec("DELETE FROM elevation_cache");
    const post = (payload: string) =>
      app.inject({
        method: "POST",
        url: "/api/elevation-cache/import",
        headers: { "content-type": "text/plain" },
        payload,
      });
    expect((await post(dump)).json()).toEqual({ rowsBefore: 0, rowsAfter: 1, added: 1 });
    expect((await db.query("SELECT * FROM elevation_cache")).rows).toEqual(original);
    for (const bad of [
      "DROP TABLE elevation_cache;",
      dump + "DROP TABLE elevation_cache;",
      dump.replace("INSERT INTO elevation_cache", "INSERT INTO messages"),
      dump.replace("'1.0000'", "'1.0000; DROP TABLE elevation_cache;'"),
      dump.replace("'1.0000'", "'1.0'"),
      dump.replace("12.5", "1e999"),
      dump.replace("12.5", "NaN"),
      dump.replace(/, '[^']*'\)/, ", 'invalid')"),
      dump + "SELECT 1;",
    ]) {
      expect((await post(bad)).statusCode).toBe(400);
      expect((await db.query("SELECT * FROM elevation_cache")).rows).toEqual(original);
    }
    expect((await post(dump)).json()).toEqual({ rowsBefore: 1, rowsAfter: 1, added: 0 });
  } finally {
    await app.close();
    await db.close();
  }
});

it("round trips multiple export batches with real column types", async () => {
  const db = new PGlite();
  const app = Fastify();
  await runMigrations(db);
  await registerTerrainCacheRoutes(app, db);
  try {
    for (let i = 0; i < 1001; i++) {
      await db.query("INSERT INTO elevation_cache VALUES ($1,$2,$3,$4)", [
        (-40 + i / 10000).toFixed(4),
        (-120 + i / 10000).toFixed(4),
        (i - 500) / 7.3 + 0.12345,
        "2026-12-16T00:00:00Z",
      ]);
    }
    const select = "SELECT * FROM elevation_cache ORDER BY lat_key, lon_key";
    const original = (await db.query(select)).rows;
    const exported = await app.inject("/api/elevation-cache/export");
    expect(exported.statusCode).toBe(200);
    expect(exported.body.match(/INSERT INTO elevation_cache/g)).toHaveLength(3);
    await db.exec("DELETE FROM elevation_cache");
    const imported = await app.inject({
      method: "POST",
      url: "/api/elevation-cache/import",
      headers: { "content-type": "text/plain" },
      payload: exported.body,
    });
    expect(imported.statusCode).toBe(200);
    expect(imported.json()).toEqual({ rowsBefore: 0, rowsAfter: 1001, added: 1001 });
    expect((await db.query(select)).rows).toEqual(original);
  } finally {
    await app.close();
    await db.close();
  }
});

it("limits large text bodies to the import route", async () => {
  const db = new PGlite();
  const app = Fastify();
  await runMigrations(db);
  await registerTerrainCacheRoutes(app, db);
  app.post("/unrelated", async () => ({ ok: true }));
  try {
    const payload = "-- " + "x".repeat(1024 * 1024) + "\n";
    const request = { method: "POST" as const, headers: { "content-type": "text/plain" }, payload };
    const imported = await app.inject({ ...request, url: "/api/elevation-cache/import" });
    expect(imported.statusCode).toBe(200);
    expect(imported.json()).toEqual({ rowsBefore: 0, rowsAfter: 0, added: 0 });
    expect((await app.inject({ ...request, url: "/unrelated" })).statusCode).toBe(413);
  } finally {
    await app.close();
    await db.close();
  }
});
