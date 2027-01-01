import { ImportEnrichmentBatchDto, ResolveEnrichmentConflictDto, QueryEnrichmentConflicts } from "@rajtantra/common-types";
import { NotFoundException } from "@nestjs/common";
import { syncTransaction, importContacts, resolveConflict, rollbackContacts, requireAdmin } from "./enrichment";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  CreatePhoneBookContactDto,
  PhoneBookSource,
  QueryPhoneBookContactsDto,
  SyncPhoneBookContactsDto,
  UserRole,
  VoterClassification,
} from "@rajtantra/common-types";
import { Prisma, Role } from "@prisma/client";
import { loadKaryakartaAssignment, voterScopeFilter, type KaryakartaWorkforceScope } from "../../common/utils/karyakarta-scope.util";

@Injectable()
export class PhoneBookService {
  constructor(private readonly prisma: PrismaService) {}

  normalizePhoneLast10(raw: string): string {
    const digits = raw.replace(/\D/g, "");
    if (digits.length < 7) {
      throw new BadRequestException(`Invalid phone number: '${raw}'`);
    }
    return digits.length >= 10 ? digits.slice(-10) : digits;
  }

  private sanitizeCsvText(val: string): string {
    const escaped = val.replace(/"/g, '""');
    if (/^[=@\t\r]/.test(escaped)) {
      return `"'${escaped}"`;
    }
    return `"${escaped}"`;
  }

  private async findMatchingVotersByPhone(
    organizationId: string,
    normalizedPhones: string[],
    assignedBooths: KaryakartaWorkforceScope | null,
  ) {
    const tenDigitPhones = normalizedPhones.filter((p) => p.length === 10);
    if (tenDigitPhones.length === 0) return new Map<string, any>();

    const candidates = await this.prisma.voter.findMany({
      where: {
        organizationId,
        ...voterScopeFilter(assignedBooths),
        OR: tenDigitPhones.slice(0, 250).flatMap((p10) => [
          { phone: { contains: p10 } },
          { whatsapp: { contains: p10 } },
        ]),
      },
      select: {
        id: true,
        name: true,
        epicId: true,
        boothNumber: true,
        classification: true,
        phone: true,
        whatsapp: true,
      },
      take: 500,
    });

    const matchMap = new Map<string, (typeof candidates)[number]>();
    for (const voter of candidates) {
      const pDigits = (voter.phone || "").replace(/\D/g, "").slice(-10);
      const wDigits = (voter.whatsapp || "").replace(/\D/g, "").slice(-10);
      if (pDigits.length === 10 && !matchMap.has(pDigits)) {
        matchMap.set(pDigits, voter);
      }
      if (wDigits.length === 10 && !matchMap.has(wDigits)) {
        matchMap.set(wDigits, voter);
      }
    }
    return matchMap;
  }

  async syncContacts(
    organizationId: string,
    user: AuthenticatedUser,
    dto: SyncPhoneBookContactsDto,
  ) {
    const assignedBooths = await loadKaryakartaAssignment(this.prisma, user);
    const ownerBooths = assignedBooths ? assignedBooths.booths.join(",").slice(0, 255) : null;

    const deduped = new Map<
      string,
      { name: string; phone: string; normalizedPhone: string; deviceContactId?: string }
    >();
    for (const c of dto.contacts) {
      const digits = c.phone.replace(/\D/g, "");
      if (digits.length < 7) continue;
      const normalizedPhone = digits.length >= 10 ? digits.slice(-10) : digits;
      if (!deduped.has(normalizedPhone)) {
        deduped.set(normalizedPhone, {
          name: c.name.trim(),
          phone: c.phone.trim(),
          normalizedPhone,
          deviceContactId: c.deviceContactId,
        });
      }
    }

    const entries = Array.from(deduped.values());
    const normalizedKeys = entries.map((e) => e.normalizedPhone);
    const voterMatches = await this.findMatchingVotersByPhone(
      organizationId,
      normalizedKeys,
      assignedBooths,
    );

    const existing = await this.prisma.phoneBookContact.findMany({
      where: {
        organizationId,
        ownerUserId: user.id,
        normalizedPhone: { in: normalizedKeys },
      },
      select: { id: true, normalizedPhone: true },
    });
    const existingSet = new Set(existing.map((e) => e.normalizedPhone));

    let insertedCount = 0;
    let updatedCount = 0;
    let matchedVoterCount = 0;
    const now = new Date();

    for (const entry of entries) {
      const matched = voterMatches.get(entry.normalizedPhone);
      if (matched) matchedVoterCount += 1;
      if (existingSet.has(entry.normalizedPhone)) updatedCount += 1;
      else insertedCount += 1;

      await this.prisma.phoneBookContact.upsert({
        where: {
          organizationId_ownerUserId_normalizedPhone: {
            organizationId,
            ownerUserId: user.id,
            normalizedPhone: entry.normalizedPhone,
          },
        },
        update: {
          name: entry.name,
          phone: entry.phone,
          deviceContactId: entry.deviceContactId,
          ownerName: user.name || "Team Member",
          ownerRole: user.role as unknown as Role,
          ownerBooths,
          linkedVoterId: matched?.id ?? null,
          linkedEpicId: matched?.epicId ?? null,
          boothNumber: matched?.boothNumber ?? null,
          matchStatus: matched ? "MATCHED" : "UNMAPPED",
          syncedAt: now,
        },
        create: {
          id: randomUUID(),
          organizationId,
          ownerUserId: user.id,
          ownerRole: user.role as unknown as Role,
          ownerName: user.name || "Team Member",
          ownerBooths,
          name: entry.name,
          phone: entry.phone,
          normalizedPhone: entry.normalizedPhone,
          deviceContactId: entry.deviceContactId,
          source: PhoneBookSource.MOBILE_SYNC,
          linkedVoterId: matched?.id ?? null,
          linkedEpicId: matched?.epicId ?? null,
          boothNumber: matched?.boothNumber ?? null,
          matchStatus: matched ? "MATCHED" : "UNMAPPED",
          syncedAt: now,
        },
      });
    }

    await this.prisma.phoneBookSyncLog.create({
      data: {
        id: randomUUID(),
        organizationId,
        ownerUserId: user.id,
        ownerName: user.name || "Team Member",
        deviceType: dto.deviceType,
        totalReceived: dto.contacts.length,
        insertedCount,
        updatedCount,
        matchedVoterCount,
        syncedAt: now,
      },
    });

    return {
      syncedCount: entries.length,
      newAdded: insertedCount,
      updatedCount,
      matchedCount: matchedVoterCount,
      lastSyncedAt: now.toISOString(),
    };
  }

  async createManualContact(
    organizationId: string,
    user: AuthenticatedUser,
    dto: CreatePhoneBookContactDto,
  ) {
    const normalizedPhone = this.normalizePhoneLast10(dto.phone);
    const assignedBooths = await loadKaryakartaAssignment(this.prisma, user);
    const ownerBooths = assignedBooths ? assignedBooths.booths.join(",").slice(0, 255) : null;

    let matchedVoter: {
      id: string;
      epicId: string | null;
      boothNumber: string | null;
    } | null = null;

    const epic = dto.linkedEpicId?.trim().toUpperCase() || null;
    if (epic) {
      matchedVoter = await this.prisma.voter.findFirst({
        where: {
          organizationId,
          epicId: epic,
          ...voterScopeFilter(assignedBooths),
        },
        select: { id: true, epicId: true, boothNumber: true },
      });
    } else {
      const matchMap = await this.findMatchingVotersByPhone(
        organizationId,
        [normalizedPhone],
        assignedBooths,
      );
      matchedVoter = matchMap.get(normalizedPhone) ?? null;
    }

    const now = new Date();
    const link = {
      familyName: dto.familyName?.trim() || (dto.familyName === undefined ? undefined : null),
      notes: dto.notes?.trim() || (dto.notes === undefined ? undefined : null),
      linkedVoterId: matchedVoter?.id ?? null,
      linkedEpicId: matchedVoter?.epicId ?? epic,
      boothNumber: matchedVoter?.boothNumber ?? (assignedBooths ? null : dto.boothNumber || null),
      matchStatus: matchedVoter ? "MATCHED" : "UNMAPPED",
    };
    return this.prisma.phoneBookContact.upsert({
      where: {
        organizationId_ownerUserId_normalizedPhone: {
          organizationId,
          ownerUserId: user.id,
          normalizedPhone,
        },
      },
      update: {
        name: dto.name.trim(),
        phone: dto.phone.trim(),
        ownerName: user.name || "Team Member",
        ownerRole: user.role as unknown as Role,
        ownerBooths,
        ...link,
        syncedAt: now,
      },
      create: {
        id: randomUUID(),
        organizationId,
        ownerUserId: user.id,
        ownerRole: user.role as unknown as Role,
        ownerName: user.name || "Team Member",
        ownerBooths,
        name: dto.name.trim(),
        phone: dto.phone.trim(),
        normalizedPhone,
        source: PhoneBookSource.MANUAL_ADD,
        ...link,
        syncedAt: now,
      },
      include: {
        owner: { select: { id: true, name: true, role: true } },
        linkedVoter: {
          select: {
            id: true,
            name: true,
            epicId: true,
            classification: true,
            boothNumber: true,
          },
        },
      },
    });
  }

  private resolveScopedOwnerFilter(
    user: AuthenticatedUser,
    requestedOwnerId?: string,
  ): string | undefined {
    if (user.role === UserRole.KARYAKARTA) {
      if (requestedOwnerId && requestedOwnerId !== user.id) {
        throw new ForbiddenException(
          "Karyakarta can only view and export their own phone book contacts.",
        );
      }
      return user.id;
    }
    return requestedOwnerId?.trim() || undefined;
  }

  async listContacts(
    organizationId: string,
    user: AuthenticatedUser,
    query: QueryPhoneBookContactsDto,
  ) {
    const scopedOwnerId = this.resolveScopedOwnerFilter(user, query.ownerUserId);

    const cleanBooth = query.boothNumber?.trim().replace(/^Booth\s*#?/i, "").replace(/^#/, "");
    const where: Prisma.PhoneBookContactWhereInput = {
      organizationId,
      ...(scopedOwnerId ? { ownerUserId: scopedOwnerId } : {}),
      ...(cleanBooth
        ? {
            boothNumber: {
              in: [cleanBooth, `#${cleanBooth}`, `Booth ${cleanBooth}`, `Booth #${cleanBooth}`],
            },
          }
        : {}),
    };
    const scope = await loadKaryakartaAssignment(this.prisma, user);
    voterScopeFilter(scope, cleanBooth);
    where.AND = [{ OR: [
      { linkedVoterId: null },
      { linkedVoter: { organizationId, ...voterScopeFilter(scope) } },
    ] }];

    if (query.phoneStatus === "MATCHED") {
      where.linkedVoterId = { not: null };
    } else if (query.phoneStatus === "UNMAPPED") {
      where.linkedVoterId = null;
    }

    if (query.classification) {
      where.linkedVoter = {
        organizationId, ...voterScopeFilter(scope),
        classification: query.classification as VoterClassification,
      };
    }

    if (query.q && query.q.trim()) {
      const term = query.q.trim();
      where.OR = [
        { name: { contains: term } },
        { familyName: { contains: term } },
        { notes: { contains: term } },
        { phone: { contains: term } },
        { normalizedPhone: { contains: term } },
        { linkedEpicId: { contains: term } },
        { linkedVoter: { organizationId, ...voterScopeFilter(scope), name: { contains: term } } },
      ];
    }

    const [rawContacts, latestSyncLog, ownerAggregates] = await Promise.all([
      this.prisma.phoneBookContact.findMany({
        where,
        orderBy: [{ syncedAt: "desc" }, { name: "asc" }, { id: "asc" }],
        take: query.groupDuplicates ? 2000 : query.limit,
        skip: query.groupDuplicates ? 0 : (query.page - 1) * query.limit,
        include: {
          owner: {
            select: { id: true, name: true, role: true, assignedBooths: true },
          },
          linkedVoter: {
            select: {
              id: true,
              name: true,
              marathiName: true,
              epicId: true,
              boothNumber: true,
              serialNumber: true,
              classification: true,
              familyHead: true,
            },
          },
        },
      }),
      this.prisma.phoneBookSyncLog.findFirst({
        where: {
          organizationId,
          ...(scopedOwnerId ? { ownerUserId: scopedOwnerId } : {}),
        },
        orderBy: { syncedAt: "desc" },
      }),
      this.prisma.phoneBookContact.groupBy({
        by: ["ownerUserId"],
        where: {
          organizationId,
          ...(user.role === UserRole.KARYAKARTA ? { ownerUserId: user.id } : {}),
        },
        _count: { _all: true },
      }),
    ]);

    const totalCount = query.groupDuplicates
      ? rawContacts.length
      : await this.prisma.phoneBookContact.count({ where });

    const ownerIds = ownerAggregates.map((o) => o.ownerUserId);
    const ownerUsers =
      ownerIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: ownerIds } },
            select: { id: true, name: true, role: true, assignedBooths: true },
          })
        : [];
    const ownerUserMap = new Map(ownerUsers.map((u) => [u.id, u]));
    const owners = ownerAggregates.map((agg) => {
      const u = ownerUserMap.get(agg.ownerUserId);
      return {
        id: agg.ownerUserId,
        name: u?.name || "Team Member",
        role: u?.role || UserRole.KARYAKARTA,
        assignedBooths: u?.assignedBooths || null,
        contactsCount: agg._count._all,
      };
    });

    if (query.groupDuplicates && user.role !== UserRole.KARYAKARTA) {
      const grouped = new Map<
        string,
        {
          id: string;
          name: string;
          phone: string;
          normalizedPhone: string;
          boothNumber: string | null;
          familyName: string | null;
          notes: string | null;
          linkedEpicId: string | null;
          source: string;
          linkedVoter: (typeof rawContacts)[number]["linkedVoter"];
          owner: (typeof rawContacts)[number]["owner"];
          duplicateCount: number;
          owners: Array<{
            ownerId: string;
            ownerName: string;
            ownerRole: string;
            savedAsName: string;
            source: string;
          }>;
          syncedAt: Date;
        }
      >();

      for (const c of rawContacts) {
        const existingGroup = grouped.get(c.normalizedPhone);
        const ownerEntry = {
          ownerId: c.ownerUserId,
          ownerName: c.owner?.name || c.ownerName || "Unknown",
          ownerRole: c.owner?.role || String(c.ownerRole) || UserRole.KARYAKARTA,
          savedAsName: c.name,
          source: c.source,
        };
        if (!existingGroup) {
          grouped.set(c.normalizedPhone, {
            id: c.id,
            name: c.name,
            phone: c.phone,
            normalizedPhone: c.normalizedPhone,
            boothNumber: c.boothNumber,
            linkedEpicId: c.linkedEpicId,
            source: c.source,
            familyName: c.familyName,
            notes: c.notes,
            linkedVoter: c.linkedVoter,
            owner: c.owner,
            duplicateCount: 1,
            owners: [ownerEntry],
            syncedAt: c.syncedAt,
          });
        } else {
          existingGroup.duplicateCount += 1;
          existingGroup.owners.push(ownerEntry);
          if (!existingGroup.linkedVoter && c.linkedVoter) {
            existingGroup.linkedVoter = c.linkedVoter;
            existingGroup.linkedEpicId = c.linkedEpicId;
            existingGroup.boothNumber = c.boothNumber;
          }
        }
      }

      const groupedList = Array.from(grouped.values());
      const paged = groupedList.slice(
        (query.page - 1) * query.limit,
        query.page * query.limit,
      );

      return {
        contacts: paged,
        owners,
        lastSync: latestSyncLog,
        meta: {
          page: query.page,
          limit: query.limit,
          totalRecords: groupedList.length,
          totalPages: Math.ceil(groupedList.length / query.limit) || 1,
          groupedDuplicates: true,
        },
      };
    }

    return {
      contacts: rawContacts,
      owners,
      lastSync: latestSyncLog,
      meta: {
        page: query.page,
        limit: query.limit,
        totalRecords: totalCount,
        totalPages: Math.ceil(totalCount / query.limit) || 1,
        groupedDuplicates: false,
      },
    };
  }

  async exportContacts(
    organizationId: string,
    user: AuthenticatedUser,
    query: QueryPhoneBookContactsDto,
    format: "csv" | "vcf" | "json",
  ) {
    const result = await this.listContacts(organizationId, user, {
      ...query,
      page: 1,
      limit: 5000,
    });

    const contacts = result.contacts;

    if (format === "vcf") {
      const vcards = contacts.map((c: any) => {
        const displayName = (c.linkedVoter?.name || c.name || "Voter Contact").replace(/[\r\n;]/g, " ");
        const tel = c.phone || `+91${c.normalizedPhone}`;
        const noteParts = [
          c.boothNumber ? `Booth ${c.boothNumber}` : null,
          c.linkedEpicId ? `EPIC ${c.linkedEpicId}` : null,
          c.owner?.name ? `Owner: ${c.owner.name}` : c.ownerName ? `Owner: ${c.ownerName}` : null,
        ].filter(Boolean);
        return [
          "BEGIN:VCARD",
          "VERSION:3.0",
          `FN:${displayName}`,
          `TEL;TYPE=CELL:${tel}`,
          noteParts.length > 0 ? `NOTE:${noteParts.join(" | ")}` : null,
          "END:VCARD",
        ]
          .filter(Boolean)
          .join("\r\n");
      });

      return {
        format: "vcf" as const,
        filename: `phone-book-contacts-${new Date().toISOString().slice(0, 10)}.vcf`,
        contentType: "text/vcard; charset=utf-8",
        data: vcards.join("\r\n"),
        totalExported: contacts.length,
      };
    }

    if (format === "csv") {
      const headers = [
        "Name",
        "Phone",
        "Booth",
        "EPIC ID",
        "Matched Voter",
        "Sentiment",
        "Source",
        "Synced From / Owner",
      ];
      const rows = contacts.map((c: any) => {
        const ownerNames =
          Array.isArray(c.owners) && c.owners.length > 0
            ? c.owners.map((o: any) => `${o.ownerName} (${o.ownerRole})`).join("; ")
            : c.owner?.name
              ? `${c.owner.name} (${c.owner.role})`
              : c.ownerName
                ? `${c.ownerName} (${c.ownerRole})`
                : "";
        return [
          this.sanitizeCsvText(String(c.name || "")),
          this.sanitizeCsvText(String(c.phone || "")),
          this.sanitizeCsvText(String(c.boothNumber || "")),
          this.sanitizeCsvText(String(c.linkedEpicId || "")),
          this.sanitizeCsvText(String(c.linkedVoter?.name || "Unmapped")),
          this.sanitizeCsvText(String(c.linkedVoter?.classification || "")),
          this.sanitizeCsvText(String(c.source || "")),
          this.sanitizeCsvText(ownerNames),
        ].join(",");
      });

      return {
        format: "csv" as const,
        filename: `phone-book-contacts-${new Date().toISOString().slice(0, 10)}.csv`,
        contentType: "text/csv; charset=utf-8",
        data: `\uFEFF${headers.join(",")}\r\n${rows.join("\r\n")}`,
        totalExported: contacts.length,
      };
    }

    return {
      format: "json" as const,
      contacts,
      totalExported: contacts.length,
    };
  }

  async getSyncLogs(
    organizationId: string,
    user: AuthenticatedUser,
    limit = 25,
  ) {
    const scopedOwnerId = user.role === UserRole.KARYAKARTA ? user.id : undefined;
    const logs = await this.prisma.phoneBookSyncLog.findMany({
      where: {
        organizationId,
        ...(scopedOwnerId ? { ownerUserId: scopedOwnerId } : {}),
      },
      orderBy: { syncedAt: "desc" },
      take: Math.min(Math.max(limit, 1), 100),
    });
    return { logs };
  }

  importEnrichmentBatch(org: string, user: AuthenticatedUser, dto: ImportEnrichmentBatchDto) {
    return syncTransaction(this.prisma, org, user, (tx) => importContacts(tx, org, user, dto));
  }

  listEnrichmentBatches(organizationId: string, user: AuthenticatedUser) {
    requireAdmin(organizationId, user);
    return this.prisma.contactEnrichmentBatch.findMany({
      where: { organizationId },
      orderBy: { versionNumber: "desc" },
    });
  }

  async getEnrichmentBatch(organizationId: string, user: AuthenticatedUser, id: string) {
    requireAdmin(organizationId, user);
    const batch = await this.prisma.contactEnrichmentBatch.findFirst({
      where: { organizationId, id },
      include: {
        conflicts: { where: { organizationId }, orderBy: { rowNumber: "asc" } },
        mutations: { where: { organizationId }, orderBy: { sequence: "asc" } },
      },
    });
    if (!batch) throw new NotFoundException("Batch not found.");
    return batch;
  }

  listEnrichmentConflicts(
    organizationId: string,
    user: AuthenticatedUser,
    query: QueryEnrichmentConflicts,
  ) {
    requireAdmin(organizationId, user);
    return this.prisma.contactEnrichmentConflict.findMany({
      where: { organizationId, status: query.status, batchId: query.batchId },
      orderBy: [{ createdAt: "desc" }, { rowNumber: "asc" }],
      include: { batch: { select: { versionNumber: true } } },
    });
  }

  resolveEnrichmentConflict(
    org: string,
    user: AuthenticatedUser,
    id: string,
    dto: ResolveEnrichmentConflictDto,
  ) {
    return syncTransaction(this.prisma, org, user, (tx) => resolveConflict(tx, org, user, id, dto));
  }

  rollbackEnrichmentBatch(org: string, user: AuthenticatedUser, id: string) {
    return syncTransaction(this.prisma, org, user, (tx) => rollbackContacts(tx, org, user, id));
  }
}
