import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const {
  PGlite,
} = require("../../../../node_modules/.pnpm/@electric-sql+pglite@0.4.3/node_modules/@electric-sql/pglite");
const subject = "debc09d1-c8e6-431c-9a82-3fec31e25f64";
const first = "35b93636-9488-4d93-a683-1b420ea97ca2";
const second = "35b93636-9488-4d93-a683-1b420ea97ca3";
async function database() {
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role;");
  await db.exec(
    await readFile(
      "infra/arch3r-managed-test/supabase/migrations/20261223000000_test_ledger.sql",
      "utf8",
    ),
  );
  return db;
}
describe("managed test SQL", () => {
  it("keeps request IDs unique after settlement and charges once", async () => {
    const db = await database();
    const admit = (id: string) =>
      db.query("select public.managed_test_admit($1,$2) as id", [subject, id]);
    const run = (await admit(first)).rows[0].id;
    await expect(admit(second)).rejects.toThrow();
    await db.query("select public.managed_test_settle($1,$2,$3)", [run, "gen", 1000]);
    await db.query("select public.managed_test_settle($1,$2,$3)", [run, "gen", 1000]);
    expect(
      (await db.query("select spent_micros from managed_test_private.grant_account")).rows[0]
        .spent_micros,
    ).toBe(1000);
    await expect(admit(first)).rejects.toThrow();
    const next = (await admit(second)).rows[0].id;
    await db.query("select public.managed_test_settle($1,$2,$3)", [next, "gen2", 24999000]);
    await expect(admit("35b93636-9488-4d93-a683-1b420ea97ca4")).rejects.toThrow();
    await db.close();
  });
  it("admits only one competing request and preserves unresolved reservations", async () => {
    const db = await database();
    const admit = (id: string) =>
      db.query("select public.managed_test_admit($1,$2) as id", [subject, id]);
    const results = await Promise.allSettled([admit(first), admit(second)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    await expect(admit("35b93636-9488-4d93-a683-1b420ea97ca4")).rejects.toThrow();
    expect((await db.query("select state from managed_test_private.runs")).rows).toEqual([
      { state: "reserved" },
    ]);
    await db.close();
  });
  it("prevents anonymous and authenticated access to ledger and RPCs", async () => {
    const db = await database();
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role}`);
      await expect(db.query("select * from managed_test_private.runs")).rejects.toThrow();
      await expect(
        db.query("select public.managed_test_admit($1,$2)", [subject, first]),
      ).rejects.toThrow();
      await expect(
        db.query("select public.managed_test_settle($1,$2,$3)", [first, "gen", 1]),
      ).rejects.toThrow();
      await db.exec("reset role");
    }
    await db.exec("set role service_role");
    expect(
      (await db.query("select public.managed_test_admit($1,$2)", [subject, first])).rows,
    ).toHaveLength(1);
    await db.exec("reset role");
    await db.close();
  });
});
