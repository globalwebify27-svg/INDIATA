"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, realpathSync } = require("node:fs");
const { resolve } = require("node:path");
const bcrypt = require("bcryptjs");
const { Prisma, PrismaClient } = require("@prisma/client");
const { buildFixture, version } = require("./manifest.cjs");
const { verifyManifest } = require("./verify.cjs");

const schema = "rajtantra_phase03_demo";
const target = "127.0.0.1:3317/" + schema;
const serverDirectory = resolve(__dirname, "..", "..", "..", "..",
  "..", ".phase03-runtime", "mariadb");
const lockName = "rajtantra_phase03_demo:phase03-demo-v1";
const mode = process.argv[2];
const modes = ["--validate-offline", "--check-target", "--dry-run", "--apply"];
const statelessFields = new Set(["lastLoginAt", "deviceUuid"]);
const bootstrapModels = new Set(["RoleDefinition", "Permission", "RolePermission", "Portal"]);

function validatedUrl(input) {
  let url;
  try { url = new URL(input); }
  catch { throw new Error("Explicit P03_ISOLATED_DATABASE_URL required."); }
  if (url.protocol !== "mysql:" || url.hostname !== "127.0.0.1" || url.port !== "3317" ||
      url.pathname !== "/" + schema || url.username !== "phase03_fixture_writer" ||
      !url.password || url.search || url.hash) {
    throw new Error("Refused database URL outside the approved isolated fixture target.");
  }
  url.searchParams.set("connection_limit", "1");
  return url.href;
}

function runtimeInputs() {
  const password = process.env.P03_SYNTHETIC_PASSWORD;
  if (typeof password !== "string" || Buffer.byteLength(password) < 16 || Buffer.byteLength(password) > 72) {
    throw new Error("Supply the synthetic password from the approved secret store using the process environment.");
  }
  let workforceKeys;
  try { workforceKeys = JSON.parse(process.env.P03_WORKFORCE_KEYS ?? ""); }
  catch { throw new Error("Supply the isolated workforce keys in the process environment."); }
  const keys = ["A", "B"].flatMap((tenant) =>
    ["activation", "reactivation"].map((kind) => workforceKeys?.[tenant]?.[kind]));
  if (!keys.every((key) => typeof key === "string" && /^[A-Z0-9]{8,12}$/.test(key)) || new Set(keys).size !== 4) {
    throw new Error("Four distinct uppercase isolated workforce keys are required.");
  }
  return { password, workforceKeys };
}

function comparable(value) {
  if (value instanceof Date) return value.toISOString();
  if (Prisma.Decimal.isDecimal(value)) return value.toString();
  return value;
}

async function verifyTarget(db) {
  const [actual] = await db.$queryRaw(
    Prisma.sql`SELECT DATABASE() AS name, @@port AS port, @@datadir AS dataDir,
      VERSION() AS serverVersion, CURRENT_USER() AS account, @@event_scheduler AS scheduler,
      @@foreign_key_checks AS foreignKeys`,
  );
  const canonical = (path) => realpathSync(path).toLowerCase();
  if (actual?.name !== schema || Number(actual.port) !== 3317 || !actual.account.startsWith("phase03_fixture_writer@") ||
      !actual.serverVersion.includes("MariaDB") ||
      canonical(actual.dataDir) !== canonical(serverDirectory) ||
      !["OFF", "DISABLED"].includes(actual.scheduler) || Number(actual.foreignKeys) !== 1) {
    throw new Error("Isolated server identity, event scheduler or foreign-key checks failed verification.");
  }
}

async function resolveAssignments(tx, fixture) {
  const [roles, portals, permissions, rolePermissions] = await Promise.all([
    tx.roleDefinition.findMany({ select: { id: true, code: true, isSystem: true } }),
    tx.portal.findMany({ select: { id: true, key: true, baseUrl: true } }),
    tx.permission.count(),
    tx.rolePermission.count(),
  ]);
  if (roles.length !== 4 || portals.length !== 4 || permissions !== 39 || rolePermissions !== 87) {
    throw new Error("The reviewed isolated RBAC references must be provisioned first.");
  }
  const roleByCode = new Map(roles.filter((role) => role.isSystem).map((role) => [role.code, role.id]));
  const portalByKey = new Map(portals.filter((portal) => portal.baseUrl.startsWith("http://127.0.0.1:3103/"))
    .map((portal) => [portal.key, portal.id]));
  return fixture.models.User.map((user) => {
    const roleId = roleByCode.get(user.role);
    const portalId = portalByKey.get(fixture.rolePortal[user.role]);
    if (!roleId || !portalId) throw new Error("The isolated role or portal reference does not match the manifest.");
    return { userId: user.id, roleId, portalId };
  });
}

async function classifyRows(tx, rows, model, password) {
  const delegate = tx[model[0].toLowerCase() + model.slice(1)];
  const current = await delegate.findMany();
  const currentById = new Map(current.map((row) => [row.id, row]));
  const plannedById = new Map(rows.map((row) => [row.id, row]));
  assert(current.every((row) => plannedById.has(row.id)), "Unexpected preexisting rows in " + model);
  for (const present of current) {
    const expected = plannedById.get(present.id);
    for (const [field, value] of Object.entries(expected)) {
      if (model === "User" && statelessFields.has(field)) continue;
      if (field === "passwordHash") {
        assert(present[field] && await bcrypt.compare(password, present[field]), "Credential mismatch in " + model);
        continue;
      }
      const normalized = Prisma.Decimal.isDecimal(present[field]) ? new Prisma.Decimal(value).toString() : comparable(value);
      assert.equal(comparable(present[field]), normalized, "Collision in " + model + "." + field);
    }
  }
  return { delegate, pending: rows.filter((row) => !currentById.has(row.id)), identical: current.length };
}

async function classifyAssignments(tx, assignments) {
  const [actualRoles, actualPortals] = await Promise.all([tx.userRole.findMany(), tx.portalAssignment.findMany()]);
  const roles = assignments.map(({ userId, roleId }) => ({ userId, roleId }));
  const portals = assignments.map(({ userId, portalId }) => ({ userId, portalId, isDefault: true }));
  const classify = (existing, expected, key) => {
    const wanted = new Map(expected.map((row) => [row.userId + ":" + row[key], row]));
    for (const row of existing) {
      const id = row.userId + ":" + row[key];
      const desired = wanted.get(id);
      assert(desired && (key !== "portalId" || row.isDefault), "Unexpected preexisting " + key + " assignment.");
      wanted.delete(id);
    }
    return [...wanted.values()];
  };
  return { roles: classify(actualRoles, roles, "roleId"), portals: classify(actualPortals, portals, "portalId") };
}

function verifyBackupEvidence() {
  const evidencePath = process.env.P03_RESTORE_EVIDENCE;
  const snapshotPath = process.env.P03_BASELINE_SQL;
  if (!evidencePath || !snapshotPath) throw new Error("Restore evidence and an isolated baseline snapshot are required before apply.");
  const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
  const bytes = readFileSync(snapshotPath);
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (evidence.fixture !== version || evidence.target !== target || evidence.snapshotSha256 !== hash ||
      evidence.restoreTarget !== "127.0.0.1:3318/rajtantra_phase03_restore" ||
      evidence.foreignKeysVerified !== true || evidence.inventoryMatches !== true) {
    throw new Error("Isolated baseline restore evidence is missing or does not describe the supplied snapshot.");
  }
}

async function run(db, fixture, password, apply) {
  return db.$transaction(async (tx) => {
    const plannedModels = new Set([...Object.keys(fixture.models), ...bootstrapModels, "UserRole", "PortalAssignment"]);
    for (const { name } of Prisma.dmmf.datamodel.models) {
      if (plannedModels.has(name)) continue;
      const delegate = tx[name[0].toLowerCase() + name.slice(1)];
      if (await delegate.count()) throw new Error("Unexpected preexisting rows in " + name);
    }
    const links = await classifyAssignments(tx, await resolveAssignments(tx, fixture));
    const changes = {};
    for (const [model, rows] of Object.entries(fixture.models)) {
      changes[model] = await classifyRows(tx, rows, model, password);
    }
    const totals = Object.fromEntries(Object.entries(changes).map(([model, result]) =>
      [model, { pending: result.pending.length, identical: result.identical }]));
    if (apply) {
      const insert = async (model, pending = changes[model].pending) => {
        if (pending.length) await changes[model].delegate.createMany({ data: pending });
      };
      await insert("User", changes.User.pending.filter((user) => !user.organizationId));
      await insert("Distributor");
      await insert("Organization");
      await insert("User", changes.User.pending.filter((user) => user.organizationId));
      if (links.roles.length) await tx.userRole.createMany({ data: links.roles });
      if (links.portals.length) await tx.portalAssignment.createMany({ data: links.portals });
      for (const model of Object.keys(changes).filter((name) => !["User", "Distributor", "Organization"].includes(name))) {
        await insert(model);
      }

      const committed = {};
      for (const [name, { delegate }] of Object.entries(changes)) {
        const keys = Object.keys(fixture.models[name][0]);
        const rows = await delegate.findMany({ select: Object.fromEntries(keys.map((key) => [key, true])) });
        committed[name] = rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) =>
          [key, Prisma.Decimal.isDecimal(value) ? value.toString() : value])));
      }
      verifyManifest(committed, Prisma.dmmf.datamodel);
      const remaining = await classifyAssignments(tx, await resolveAssignments(tx, fixture));
      assert.equal(remaining.roles.length + remaining.portals.length, 0, "Missing role or portal assignment.");
    }
    return { tables: totals, roleLinksPending: links.roles.length, portalLinksPending: links.portals.length };
  }, { isolationLevel: "Serializable", timeout: 60000 });
}

async function main() {
  if (!modes.includes(mode) || process.argv.length !== 3) {
    throw new Error("Choose --validate-offline, --check-target, --dry-run or --apply.");
  }
  if (mode === "--validate-offline") {
    const fixture = buildFixture();
    console.log(JSON.stringify({ fixture: version, kpis: verifyManifest(fixture.models, Prisma.dmmf.datamodel) }, null, 2));
    return;
  }
  const connection = validatedUrl(process.env.P03_ISOLATED_DATABASE_URL);
  const db = new PrismaClient({ datasources: { db: { url: connection } } });
  try {
    await verifyTarget(db);
    if (mode === "--check-target") {
      console.log(JSON.stringify({ target, status: "verified" }));
      return;
    }
    const { password, workforceKeys } = runtimeInputs();
    const apply = mode === "--apply";
    if (apply) verifyBackupEvidence();
    const fixture = buildFixture({ passwordHash: apply ? await bcrypt.hash(password, 12) : "<dry-run>", workforceKeys });
    verifyManifest(fixture.models, Prisma.dmmf.datamodel);
    if (apply) {
      const [row] = await db.$queryRaw(Prisma.sql`SELECT GET_LOCK(${lockName}, 0) AS acquired`);
      if (Number(row.acquired) !== 1) throw new Error("Another fixture writer holds the isolated apply lock.");
    }
    try {
      const result = await run(db, fixture, password, apply);
      console.log(JSON.stringify({ target, fixture: version, mode, ...result }, null, 2));
    } finally {
      if (apply) await db.$queryRaw(Prisma.sql`SELECT RELEASE_LOCK(${lockName})`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  if (error instanceof assert.AssertionError) {
    console.error("Phase 03 validation mismatch. The fixture transaction was not committed.");
  } else if (error.code || error.name.startsWith("Prisma")) {
    console.error("Phase 03 database operation failed:", error.code ?? error.name);
  } else if (error instanceof Error && !error.message.includes("://")) {
    console.error(error.message);
  } else {
    console.error("Phase 03 operation refused.");
  }
  process.exitCode = 1;
});

