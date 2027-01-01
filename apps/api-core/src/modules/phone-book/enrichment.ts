import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  AuthenticatedUser,
  ImportEnrichmentBatchDto,
  ResolveEnrichmentConflictDto,
  UserRole,
} from "@rajtantra/common-types";
import { ContactEnrichmentConflict, EnrichmentConflictType, Prisma, Role } from "@prisma/client";
import { randomUUID } from "crypto";
import { lockOrganization, normalizeEpic } from "../../common/utils/sync-transaction";
import { PrismaService } from "../../prisma/prisma.service";

type Tx = Prisma.TransactionClient;
type Row = ImportEnrichmentBatchDto["rows"][number];
type ContactField = "phone" | "alternatePhone" | "whatsapp" | "email" | "name";
const voterSelect = {
  id: true,
  epicId: true,
  boothNumber: true,
  name: true,
  phone: true,
  alternatePhone: true,
  whatsapp: true,
  email: true,
} as const;
type Candidate = Prisma.VoterGetPayload<{ select: typeof voterSelect }>;
const phoneKey = (s?: string | null) => s?.replace(/\D/g, "").slice(-10) || "";
const nameKey = (s?: string | null) =>
  s?.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ") || "";
const nameBooth = (name: string, booth: string) =>
  JSON.stringify([nameKey(name), booth.trim().toUpperCase()]);
const candidateInfo = ({ id, name, epicId, boothNumber }: Candidate) => ({
  id,
  name,
  epicId,
  boothNumber,
});

export function requireAdmin(org: string, user: AuthenticatedUser) {
  if (
    !org ||
    !user?.id ||
    (user.role !== UserRole.SUPER_ADMIN &&
      (user.role !== UserRole.CANDIDATE_ADMIN || user.organizationId !== org))
  )
    throw new ForbiddenException("Organization administrator required.");
}

export function syncTransaction<T>(
  db: PrismaService,
  org: string,
  user: AuthenticatedUser,
  work: (tx: Tx) => Promise<T>,
) {
  requireAdmin(org, user);
  return db.$transaction(
    async (tx) => {
      await lockOrganization(tx, org);
      return work(tx);
    },
    { timeout: 180000, maxWait: 10000 },
  );
}

async function candidates(tx: Tx, org: string, rows: Row[]) {
  const epics = [...new Set(rows.map((row) => normalizeEpic(row.epicId)).filter(Boolean))];
  const booths = [
    ...new Set(rows.filter((r) => r.name && r.boothNumber).map((r) => String(r.boothNumber))),
  ];
  const phones = [
    ...new Set(
      rows.flatMap((row) => [phoneKey(row.phone), phoneKey(row.whatsapp)]).filter(Boolean),
    ),
  ];
  // One tenant scan for legacy formatted numbers, never one scan per spreadsheet row.
  const ids = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM voters WHERE organizationId=${org} AND (
      UPPER(REGEXP_REPLACE(epicId,'[[:space:]]+','')) IN (${Prisma.join(epics.length ? epics : [""])})
      OR boothNumber IN (${Prisma.join(booths.length ? booths : [""])})
      OR RIGHT(REGEXP_REPLACE(phone,'[^0-9]',''),10) IN (${Prisma.join(phones)})
      OR RIGHT(REGEXP_REPLACE(alternatePhone,'[^0-9]',''),10) IN (${Prisma.join(phones)})
      OR RIGHT(REGEXP_REPLACE(whatsapp,'[^0-9]',''),10) IN (${Prisma.join(phones)})
    )`;
  const voters = await tx.voter.findMany({
    where: { organizationId: org, id: { in: ids.map((v) => v.id) } },
    select: voterSelect,
  });
  const index = new Map<string, Map<string, Candidate>>();
  function add(key: string, v: Candidate) {
    if (!key) return;
    const group = index.get(key) ?? new Map<string, Candidate>();
    group.set(v.id, v);
    index.set(key, group);
  }
  for (const v of voters) {
    add(normalizeEpic(v.epicId) && "epic:" + normalizeEpic(v.epicId), v);
    if (v.boothNumber) add(nameBooth(v.name, v.boothNumber), v);
    for (const n of [v.phone, v.alternatePhone, v.whatsapp]) add(phoneKey(n), v);
  }
  const get = (key: string) => Array.from(index.get(key)?.values() ?? []);
  return { get, add };
}

// Only fields explicitly staged by this workflow can be written or restored.
export class EnrichmentWriter {
  private changes: Prisma.ContactEnrichmentMutationCreateManyInput[] = [];
  private updates = new Map<string, Partial<Record<ContactField, string>>>();
  private links = new Map<string, Candidate>();

  constructor(
    private tx: Tx,
    private organizationId: string,
    private user: AuthenticatedUser,
    private batchId: string,
  ) {}

  change(v: Candidate, fieldName: ContactField, value: string) {
    if (v[fieldName] === value) return;
    this.record(v, fieldName, v[fieldName], value);
    v[fieldName] = value;
    this.updates.set(v.id, { ...this.updates.get(v.id), [fieldName]: value });
  }

  private record(v: Candidate, fieldName: string, previousValue: string | null, newValue: string) {
    this.changes.push({
      organizationId: this.organizationId,
      batchId: this.batchId,
      voterId: v.id,
      fieldName,
      previousValue,
      newValue,
    });
  }

  link(v: Candidate, phone: string) {
    this.links.set(phoneKey(phone), v);
  }

  async flush() {
    const { tx, user, organizationId } = this;
    for (const [id, data] of this.updates)
      await tx.voter.update({ where: { id, organizationId }, data });
    const ownerUserId = user.id;
    const existing = await tx.phoneBookContact.findMany({
      where: { organizationId, ownerUserId, normalizedPhone: { in: [...this.links.keys()] } },
      select: {
        id: true,
        normalizedPhone: true,
        linkedVoterId: true,
        linkedEpicId: true,
        boothNumber: true,
        matchStatus: true,
      },
    });
    const byPhone = new Map(existing.map((c) => [c.normalizedPhone, c]));
    const creates: Prisma.PhoneBookContactCreateManyInput[] = [];
    for (const [normalizedPhone, v] of this.links) {
      const old = byPhone.get(normalizedPhone);
      const link = {
        linkedVoterId: v.id,
        linkedEpicId: v.epicId,
        boothNumber: v.boothNumber,
        matchStatus: "MATCHED",
      };
      if (old) {
        if (old.linkedVoterId && old.linkedVoterId !== v.id) continue;
        const { id, normalizedPhone: phone, ...before } = old;
        if (JSON.stringify(before) === JSON.stringify(link)) continue;
        await tx.phoneBookContact.update({
          where: { id, organizationId, ownerUserId },
          data: link,
        });
        this.record(
          v,
          "contact:" + normalizedPhone,
          JSON.stringify(before),
          JSON.stringify({ id, ...link }),
        );
      } else {
        const id = randomUUID();
        creates.push({
          id,
          organizationId,
          ownerUserId,
          ownerName: user.name || "Admin",
          ownerRole: user.role as unknown as Role,
          name: v.name,
          phone: normalizedPhone,
          normalizedPhone,
          source: "MANUAL_ADD",
          ...link,
        });
        this.record(
          v,
          "contact:" + normalizedPhone,
          null,
          JSON.stringify({ id, ...link, name: v.name, phone: normalizedPhone }),
        );
      }
    }
    if (creates.length) await tx.phoneBookContact.createMany({ data: creates });
    if (this.changes.length) await tx.contactEnrichmentMutation.createMany({ data: this.changes });
    return this.updates.size;
  }
}

export async function importContacts(
  tx: Tx,
  organizationId: string,
  user: AuthenticatedUser,
  dto: ImportEnrichmentBatchDto,
) {
  const last = await tx.contactEnrichmentBatch.findFirst({
    where: { organizationId },
    orderBy: { versionNumber: "desc" },
  });
  const batch = await tx.contactEnrichmentBatch.create({
    data: {
      organizationId,
      uploadedById: user.id,
      fileName: dto.fileName,
      sourceType: dto.sourceType,
      totalRows: dto.rows.length,
      versionNumber: (last?.versionNumber ?? 0) + 1,
    },
  });
  const index = await candidates(tx, organizationId, dto.rows);
  const writer = new EnrichmentWriter(tx, organizationId, user, batch.id);
  const conflicts: Prisma.ContactEnrichmentConflictCreateManyInput[] = [];
  let matchedRows = 0,
    skippedCount = 0;
  for (const row of dto.rows) {
    const phone = phoneKey(row.phone);
    const epic = normalizeEpic(row.epicId);
    const direct = epic ? index.get("epic:" + epic) : [];
    const byName =
      row.name && row.boothNumber ? index.get(nameBooth(row.name, row.boothNumber)) : [];
    const owners = index.get(phone);
    const matches = direct.length ? direct : byName.length ? byName : owners;
    if (!matches.length) {
      skippedCount++;
      continue;
    }
    const v = matches.length === 1 ? matches[0] : undefined;
    function flag(
      conflictType: EnrichmentConflictType,
      fieldName: ContactField,
      existingValue: string | null,
      incomingValue: string,
      choices: Candidate[] = matches,
    ) {
      conflicts.push({
        organizationId,
        batchId: batch.id,
        voterId: v?.id,
        rowNumber: row.rowNumber,
        incomingEpicId: epic || null,
        incomingName: row.name,
        incomingPhone: phone,
        incomingBooth: row.boothNumber,
        incomingWhatsapp: row.whatsapp && phoneKey(row.whatsapp),
        incomingEmail: row.email,
        conflictType,
        fieldName,
        existingValue,
        incomingValue,
        candidateMatchesJson: choices.map(candidateInfo),
      });
    }
    if (!v) {
      flag("AMBIGUOUS_MATCH", "phone", null, phone);
      continue;
    }
    matchedRows++;
    if (
      row.name &&
      nameKey(row.name) !== nameKey(v.name) &&
      nameKey(row.name).split(" ").sort().join(" ") !== nameKey(v.name).split(" ").sort().join(" ")
    ) {
      flag("NAME_MISMATCH", "name", v.name, row.name);
      continue;
    }
    if (!direct.length && epic && v.epicId && epic !== normalizeEpic(v.epicId)) {
      flag("SHARED_PHONE_CONFLICT", "phone", v.phone, phone);
      continue;
    }
    const fields = { phone, whatsapp: row.whatsapp && phoneKey(row.whatsapp), email: row.email };
    let blocked = false;
    for (const field of ["phone", "whatsapp", "email"] as const) {
      const value = fields[field];
      if (!value) continue;
      const others =
        field === "email" || (field === "whatsapp" && value === phone)
          ? []
          : index.get(value).filter((owner) => owner.id !== v.id);
      const current = v[field];
      if (others.length) {
        flag("SHARED_PHONE_CONFLICT", field, current, value, [v, ...others]);
        blocked = true;
      } else if (
        current?.trim() &&
        (field === "email"
          ? current.toLowerCase() !== value.toLowerCase()
          : phoneKey(current) !== value)
      ) {
        flag("PHONE_MISMATCH", field, current, value);
        blocked = true;
      }
    }
    if (blocked) continue;
    for (const field of ["phone", "whatsapp", "email"] as const) {
      const value = fields[field];
      if (value && !v[field]?.trim()) {
        writer.change(v, field, value);
        if (field !== "email") index.add(value, v);
      }
    }
    writer.link(v, phone);
  }
  const enrichedCount = await writer.flush();
  if (conflicts.length) await tx.contactEnrichmentConflict.createMany({ data: conflicts });
  const result = await tx.contactEnrichmentBatch.update({
    where: { id: batch.id, organizationId },
    data: {
      matchedRows,
      enrichedCount,
      conflictCount: conflicts.length,
      skippedCount,
      status: conflicts.length ? "COMPLETED_WITH_CONFLICTS" : "COMPLETED",
    },
  });
  await audit(tx, organizationId, user.id, batch.id, "CONTACT_IMPORT");
  return result;
}

async function audit(
  tx: Tx,
  organizationId: string,
  userId: string,
  resourceId: string,
  action: string,
  details?: object,
) {
  await tx.auditLog.create({
    data: {
      organizationId,
      userId,
      resourceId,
      action,
      resource: "ContactEnrichment",
      diff: JSON.stringify(details ?? {}),
    },
  });
}

function targetField(conflict: ContactEnrichmentConflict): ContactField {
  switch (conflict.fieldName) {
    case "name":
      return "name";
    case "email":
      return "email";
    case "whatsapp":
      return "whatsapp";
    default:
      return "phone";
  }
}

export async function resolveConflict(
  tx: Tx,
  organizationId: string,
  user: AuthenticatedUser,
  id: string,
  dto: ResolveEnrichmentConflictDto,
) {
  const conflict = await tx.contactEnrichmentConflict.findFirst({
    where: { id, organizationId },
    include: { batch: true },
  });
  if (!conflict) throw new NotFoundException("Conflict not found.");
  if (conflict.status !== "PENDING" || conflict.batch.rolledBackAt)
    throw new ConflictException("Conflict closed.");
  const status = (
    {
      KEEP_EXISTING: "KEPT_EXISTING",
      ACCEPT_INCOMING: "ACCEPTED_INCOMING",
      SAVE_AS_ALTERNATE: "SAVED_AS_ALTERNATE",
      DISMISS: "DISMISSED",
    } as const
  )[dto.resolution];
  let voterId = conflict.voterId;
  if (dto.resolution === "ACCEPT_INCOMING" || dto.resolution === "SAVE_AS_ALTERNATE") {
    if (conflict.conflictType === "AMBIGUOUS_MATCH") {
      voterId = dto.selectedVoterId ?? null;
      const candidates = conflict.candidateMatchesJson as { id: string }[];
      if (!voterId || !candidates.some((v) => v.id === voterId))
        throw new BadRequestException("Choose a listed match.");
    }
    if (!voterId) throw new BadRequestException("Select a voter.");
    const voter = await tx.voter.findFirst({
      where: { id: voterId, organizationId },
      select: voterSelect,
    });
    if (!voter) throw new NotFoundException("Voter not found.");
    const writer = new EnrichmentWriter(tx, organizationId, user, conflict.batchId);
    const alternate = dto.resolution === "SAVE_AS_ALTERNATE";
    const field = alternate ? "alternatePhone" : targetField(conflict);
    const value = alternate ? conflict.incomingPhone : conflict.incomingValue;
    if (!value) throw new BadRequestException("Missing value.");
    if (alternate && voter.alternatePhone && phoneKey(voter.alternatePhone) !== value)
      throw new ConflictException("Alternate phone is occupied.");
    if (!alternate && conflict.voterId && voter[field] !== conflict.existingValue)
      throw new ConflictException("Voter changed after this conflict was created.");
    writer.change(voter, field, value);
    if (field === "phone" || alternate) writer.link(voter, value);
    if (!alternate && field === "name" && phoneKey(voter.phone) === conflict.incomingPhone)
      writer.link(voter, conflict.incomingPhone);
    if (field === "name" && !alternate && dto.resolution === "ACCEPT_INCOMING" && !voter.phone) {
      const recheck = await candidates(tx, organizationId, [
        { rowNumber: conflict.rowNumber, phone: conflict.incomingPhone },
      ]);
      if (!recheck.get(conflict.incomingPhone).some((v) => v.id !== voter.id)) {
        writer.change(voter, "phone", conflict.incomingPhone);
        writer.link(voter, conflict.incomingPhone);
      }
    }
    await writer.flush();
  }
  const result = await tx.contactEnrichmentConflict.update({
    where: { id, organizationId, status: "PENDING" },
    data: { voterId, status, resolvedById: user.id, resolvedAt: new Date() },
  });
  await audit(tx, organizationId, user.id, id, "CONTACT_CONFLICT_RESOLVED", { status, voterId });
  return result;
}

async function undoLink(
  tx: Tx,
  organizationId: string,
  newValue: string | null,
  previousValue: string | null,
) {
  if (!newValue) return false;
  const { id, ...expected } = JSON.parse(newValue);
  const record = await tx.phoneBookContact.findFirst({ where: { id, organizationId } });
  if (
    !record ||
    Object.entries(expected).some(([key, value]) => record[key as keyof typeof record] !== value)
  )
    return false;
  if (previousValue) {
    await tx.phoneBookContact.update({
      where: { id, organizationId },
      data: JSON.parse(previousValue),
    });
  } else {
    if (
      record.notes ||
      record.familyName ||
      record.deviceContactId ||
      record.source !== "MANUAL_ADD"
    )
      return false;
    await tx.phoneBookContact.delete({ where: { id, organizationId } });
  }
  return true;
}

export async function rollbackContacts(
  tx: Tx,
  organizationId: string,
  user: AuthenticatedUser,
  batchId: string,
) {
  const batch = await tx.contactEnrichmentBatch.findFirst({
    where: { organizationId, id: batchId },
  });
  if (!batch) throw new NotFoundException("Batch not found.");
  if (batch.rolledBackAt) throw new ConflictException("Already rolled back.");
  const mutations = await tx.contactEnrichmentMutation.findMany({
    where: { organizationId, batchId, revertedAt: null, skipped: false },
    orderBy: { sequence: "desc" },
  });
  let revertedCount = 0,
    skippedSupersededCount = 0,
    contactsReverted = 0,
    contactsSkipped = 0;
  const now = new Date();
  for (const change of mutations) {
    const { id, voterId, fieldName, newValue, previousValue, sequence } = change;
    const contact = fieldName.startsWith("contact:");
    const scope = { organizationId, voterId, fieldName, revertedAt: null, skipped: false };
    const newer = await tx.contactEnrichmentMutation.findFirst({
      where: { ...scope, sequence: { gt: sequence } },
      orderBy: { sequence: "asc" },
    });
    let restored = false;
    if (newer) {
      // Splice out the withdrawn version so undoing the newer version never resurrects it.
      if (newer.previousValue === newValue)
        await tx.contactEnrichmentMutation.update({
          where: { id: newer.id, organizationId },
          data: { previousValue },
        });
    } else if (contact) {
      restored = await undoLink(tx, organizationId, newValue, previousValue);
    } else {
      if (!["phone", "alternatePhone", "name", "email", "whatsapp"].includes(fieldName))
        throw new ConflictException("Invalid mutation field.");
      const result = await tx.voter.updateMany({
        where: { id: voterId, organizationId, [fieldName]: newValue },
        data: { [fieldName]: previousValue },
      });
      restored = result.count === 1;
    }
    await tx.contactEnrichmentMutation.update({
      where: { id, organizationId },
      data: restored ? { revertedAt: now } : { skipped: true },
    });
    if (contact) {
      if (restored) contactsReverted++;
      else contactsSkipped++;
    } else if (restored) revertedCount++;
    else skippedSupersededCount++;
  }
  await tx.contactEnrichmentConflict.updateMany({
    where: { organizationId, batchId, status: "PENDING" },
    data: { status: "DISMISSED", resolvedById: user.id, resolvedAt: now },
  });
  await tx.contactEnrichmentBatch.update({
    where: { id: batchId, organizationId },
    data: { status: "ROLLED_BACK", rolledBackAt: now, rolledBackById: user.id },
  });
  const result = {
    batchId,
    revertedCount,
    skippedSupersededCount,
    contactsReverted,
    contactsSkipped,
  };
  await audit(tx, organizationId, user.id, batchId, "CONTACT_IMPORT_ROLLBACK", result);
  return result;
}
