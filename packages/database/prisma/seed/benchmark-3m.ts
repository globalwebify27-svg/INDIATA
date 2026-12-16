/**
 * Rajtantra Phase 1 — 22-30 Lakh Scale Benchmark & EXPLAIN Verification Tool
 *
 * Usage (Local/Staging MySQL ONLY):
 *   pnpm --filter @rajtantra/database exec tsx prisma/seed/benchmark-3m.ts --rows=100000 --cleanup
 *   pnpm --filter @rajtantra/database exec tsx prisma/seed/benchmark-3m.ts --rows=2500000
 *
 * Safety: Blocks execution against non-localhost databases unless --allow-remote is passed.
 */
import { randomUUID } from "crypto";
import { prisma } from "../../src/client";

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function assertSafeTarget(): void {
  const dbUrl = process.env.DATABASE_URL || "";
  const isLocal =
    dbUrl.includes("localhost") ||
    dbUrl.includes("127.0.0.1") ||
    dbUrl.includes("rajtantra-mysql");

  if (!isLocal && !hasFlag("allow-remote")) {
    throw new Error(
      "SAFETY STOP: DATABASE_URL is not localhost. Pass --allow-remote only on a dedicated staging database.",
    );
  }
}

async function runExplain(label: string, sql: string, params: unknown[]): Promise<void> {
  const t0 = performance.now();
  const rows = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `EXPLAIN ${sql}`,
    ...params,
  );
  const explainMs = (performance.now() - t0).toFixed(2);
  const first = rows[0] || {};
  console.log(
    `[EXPLAIN] ${label} | type=${String(first.type)} | key=${String(first.key)} | rows=${String(first.rows)} | extra=${String(first.Extra)} (${explainMs}ms)`,
  );
}

async function runTimed(label: string, fn: () => Promise<unknown>): Promise<void> {
  const t0 = performance.now();
  await fn();
  const ms = (performance.now() - t0).toFixed(2);
  console.log(`[TIMING]  ${label}: ${ms} ms`);
}

async function main(): Promise<void> {
  assertSafeTarget();

  const totalRows = Math.max(2000, Number(parseArg("rows", "50000")));
  const batchSize = Math.min(2000, Math.max(500, Number(parseArg("batch", "2000"))));
  const cleanup = hasFlag("cleanup");

  const orgId = `bench-org-${randomUUID().slice(0, 8)}`;
  const slug = `bench-${Date.now()}`;
  const boothCount = 300; // Typical Assembly Constituency (~300 booths)

  console.log(`\n=== Rajtantra Phase 1 Scale Benchmark ===`);
  console.log(`Target rows: ${totalRows.toLocaleString()} | Batch size: ${batchSize} | Org: ${orgId}\n`);

  await prisma.organization.create({
    data: {
      id: orgId,
      name: "Benchmark AC-162",
      slug,
      state: "Maharashtra",
      district: "Pune",
      constituencyName: "Benchmark AC-162",
      electionType: "VIDHAN_SABHA",
      status: "ACTIVE",
      planType: "ELECTION_MODULE",
    },
  });

  // Pre-create 300 polling booths
  const boothsData = Array.from({ length: boothCount }, (_, i) => ({
    id: randomUUID(),
    organizationId: orgId,
    boothNumber: String(i + 1),
    boothName: `Benchmark Booth ${i + 1}`,
    totalVoters: 0,
  }));
  await prisma.pollingBooth.createMany({ data: boothsData });

  const classifications = [
    "STRONG_SUPPORTER",
    "LEANING_SUPPORTER",
    "NEUTRAL",
    "LEANING_OPPOSITION",
    "STRONG_OPPOSITION",
  ] as const;

  const insertStart = performance.now();
  let inserted = 0;

  while (inserted < totalRows) {
    const currentBatch = Math.min(batchSize, totalRows - inserted);
    const rows = Array.from({ length: currentBatch }, (_, offset) => {
      const idx = inserted + offset;
      const boothIdx = idx % boothCount;
      const serial = Math.floor(idx / boothCount) + 1;
      const booth = boothsData[boothIdx]!;
      return {
        id: randomUUID(),
        organizationId: orgId,
        boothId: booth.id,
        boothNumber: booth.boothNumber,
        serialNumber: serial,
        epicId: `BENCH${String(idx).padStart(7, "0")}`,
        name: `Rahul Patil ${idx}`,
        marathiName: `राहुल पाटील ${idx}`,
        lastName: idx % 3 === 0 ? "Patil" : idx % 3 === 1 ? "Deshmukh" : "Joshi",
        age: 18 + (idx % 65),
        gender: idx % 2 === 0 ? "M" : "F",
        phone: `98${String(10000000 + (idx % 89999999)).padStart(8, "0")}`,
        houseNo: `${10 + (idx % 250)}`,
        address: `Sector ${(idx % 20) + 1}, Ward ${(idx % 12) + 1}, Pune`,
        classification: classifications[idx % classifications.length],
        isVisited: idx % 3 === 0,
        isVoted: idx % 2 === 0,
      };
    });

    const b0 = performance.now();
    await prisma.voter.createMany({ data: rows, skipDuplicates: true });
    inserted += currentBatch;

    if (inserted % 20000 === 0 || inserted === totalRows) {
      const batchMs = (performance.now() - b0).toFixed(0);
      const elapsedSec = ((performance.now() - insertStart) / 1000).toFixed(1);
      console.log(
        `Inserted ${inserted.toLocaleString()} / ${totalRows.toLocaleString()} rows (last ${currentBatch}-row batch: ${batchMs}ms, total elapsed: ${elapsedSec}s)`,
      );
    }
  }

  console.log("\n=== Query Plan (EXPLAIN) & Latency Verification ===");
  const sampleEpic = `BENCH${String(Math.floor(totalRows / 2)).padStart(7, "0")}`;
  const samplePhone = `98${String(10000000 + (Math.floor(totalRows / 2) % 89999999)).padStart(8, "0")}`;

  await runExplain(
    "1. Booth + Serial Cursor Pagination",
    "SELECT id, name, serialNumber FROM voters WHERE organizationId = ? AND boothNumber = ? AND serialNumber > ? ORDER BY serialNumber ASC LIMIT 50",
    [orgId, "15", 100],
  );
  await runExplain(
    "2. EPIC ID Lookup",
    "SELECT id, name, epicId FROM voters WHERE organizationId = ? AND epicId = ? LIMIT 1",
    [orgId, sampleEpic],
  );
  await runExplain(
    "3. Phone Lookup",
    "SELECT id, name, phone FROM voters WHERE organizationId = ? AND phone = ? LIMIT 20",
    [orgId, samplePhone],
  );
  await runExplain(
    "4. Household Kutumb Lookup",
    "SELECT id, name, houseNo, lastName FROM voters WHERE organizationId = ? AND boothNumber = ? AND houseNo = ?",
    [orgId, "15", "42"],
  );
  await runExplain(
    "5. FULLTEXT Name/Address Search",
    "SELECT id, name FROM voters WHERE organizationId = ? AND MATCH(name, marathiName, address) AGAINST(? IN BOOLEAN MODE) LIMIT 50",
    [orgId, "+Rahul +Patil*"],
  );

  await runTimed("Cursor Page (50 rows)", () =>
    prisma.voter.findMany({
      where: { organizationId: orgId, boothNumber: "15", serialNumber: { gt: 100 } },
      orderBy: { serialNumber: "asc" },
      take: 50,
    }),
  );

  await runTimed("EPIC Lookup", () =>
    prisma.voter.findFirst({ where: { organizationId: orgId, epicId: sampleEpic } }),
  );

  await runTimed("Single-Pass Conditional Stats Aggregation", () =>
    prisma.$queryRawUnsafe(
      `SELECT
        COUNT(*) AS totalElectors,
        SUM(classification = 'STRONG_SUPPORTER') AS strongSupporters,
        SUM(classification = 'LEANING_SUPPORTER') AS leaningSupporters,
        SUM(isVisited = 1) AS visitedCount,
        SUM(isVoted = 1) AS votedCount
      FROM voters WHERE organizationId = ?`,
      orgId,
    ),
  );

  if (cleanup) {
    console.log("\nCleaning up benchmark organization in 5,000-row chunks...");
    let deleted = 0;
    do {
      deleted = await prisma.$executeRawUnsafe(
        "DELETE FROM voters WHERE organizationId = ? LIMIT 5000",
        orgId,
      );
    } while (deleted > 0);
    await prisma.pollingBooth.deleteMany({ where: { organizationId: orgId } });
    await prisma.organization.delete({ where: { id: orgId } });
    console.log("Cleanup complete.");
  } else {
    console.log(`\nBenchmark data retained under organizationId=${orgId}.`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
