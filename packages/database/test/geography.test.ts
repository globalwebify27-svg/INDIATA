import test from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";
import { seedGeography } from "../prisma/seed/geography/geography.seeder";

test("two geography runs produce 36 states/UTs and eight complete paths", async () => {
  const nodes = new Map();
  const configs = new Map();
  const db = {
    geoLocationNode: {
      findUnique: ({ where }: any) => nodes.get(JSON.stringify(where.levelType_code)),
      upsert({ where, create }: any) {
        const key = JSON.stringify(where.levelType_code);
        if (create.parentId) assert.ok(nodes.has(create.parentId));
        if (!nodes.has(key)) nodes.set(key, { id: key, ...create });
        return nodes.get(key);
      },
    },
    electionTypeConfig: {
      findUnique: ({ where }: any) => configs.get(where.code),
      upsert({ where, create }: any) {
        configs.set(where.code, create);
      },
    },
  } as unknown as PrismaClient;
  await seedGeography(db, { dryRun: true });
  assert.equal(nodes.size, 0);
  await seedGeography(db);
  const size = nodes.size;
  const repeated = await seedGeography(db);
  assert.equal(repeated.stats.GeoLocationNode?.skipped, size);
  assert.equal(repeated.stats.ElectionTypeConfig?.skipped, 8);
  assert.equal(nodes.size, size);
  const all = [...nodes.values()];
  assert.equal(all.filter(n => n.levelType === "STATE").length, 36);
  assert.equal(all.filter(n => n.levelType === "DISTRICT").length, 36);
  assert.equal(configs.size, 8);
  for (const [code, config] of configs) {
    const levels = [];
    let current = all.find(n => n.levelType === "BOOTH" && n.electionTypeCodesJson.includes(code));
    while (current) {
      assert.ok(current.electionTypeCodesJson.includes(code));
      levels.unshift(current.levelType);
      current = nodes.get(current.parentId);
    }
    assert.deepEqual(levels, config.levelSchemaJson);
  }
});
