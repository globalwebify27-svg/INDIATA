import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import {
  type AuthenticatedUser,
  CreateKnowledgeResourceDto,
  KnowledgeElectionTier,
  QueryKnowledgeResourcesDto,
  UpdateKnowledgeResourceDto,
} from "@rajtantra/common-types";
import { Prisma } from "@prisma/client";
import { assertKaryakartaExtraPermission } from "../../common/utils/karyakarta-scope.util";

@Injectable()
export class KnowledgeCenterService {
  constructor(private readonly prisma: PrismaService) {}

  async listResources(
    organizationId: string | undefined | null,
    query: QueryKnowledgeResourcesDto,
    user?: AuthenticatedUser,
  ) {
    await assertKaryakartaExtraPermission(
      this.prisma,
      user,
      "KNOWLEDGE_CENTER",
      "Knowledge Center & Forms access has not been granted to your Karyakarta account.",
    );
    const andConditions: Prisma.KnowledgeResourceWhereInput[] = [
      { isActive: true },
    ];

    if (organizationId) {
      andConditions.push({
        OR: [{ organizationId: null }, { organizationId }],
      });
    }

    if (query.category) {
      andConditions.push({ category: query.category });
    }

    if (query.electionTier && query.electionTier !== KnowledgeElectionTier.ALL) {
      andConditions.push({
        OR: [
          { electionTier: query.electionTier },
          { electionTier: KnowledgeElectionTier.ALL },
        ],
      });
    }

    if (query.officialOnly) {
      andConditions.push({ isOfficialForm: true });
    }

    if (query.q && query.q.trim()) {
      const term = query.q.trim();
      andConditions.push({
        OR: [
          { title: { contains: term } },
          { titleLocal: { contains: term } },
          { formCode: { contains: term } },
          { summary: { contains: term } },
        ],
      });
    }

    const where: Prisma.KnowledgeResourceWhereInput = { AND: andConditions };
    const skip = (query.page - 1) * query.limit;

    const [resources, totalRecords] = await Promise.all([
      this.prisma.knowledgeResource.findMany({
        where,
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        skip,
        take: query.limit,
      }),
      this.prisma.knowledgeResource.count({ where }),
    ]);

    return {
      resources,
      meta: {
        page: query.page,
        limit: query.limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / query.limit),
      },
    };
  }

  async getResourceById(
    organizationId: string | undefined | null,
    id: string,
    user?: AuthenticatedUser,
  ) {
    await assertKaryakartaExtraPermission(
      this.prisma,
      user,
      "KNOWLEDGE_CENTER",
      "Knowledge Center & Forms access has not been granted to your Karyakarta account.",
    );
    const resource = await this.prisma.knowledgeResource.findFirst({
      where: {
        id,
        isActive: true,
        ...(organizationId
          ? { OR: [{ organizationId: null }, { organizationId }] }
          : {}),
      },
    });
    if (!resource) {
      throw new NotFoundException(`Knowledge resource '${id}' not found.`);
    }
    return resource;
  }

  async createResource(
    organizationId: string | null,
    dto: CreateKnowledgeResourceDto,
  ) {
    return this.prisma.knowledgeResource.create({
      data: {
        id: randomUUID(),
        organizationId,
        title: dto.title,
        titleLocal: dto.titleLocal ?? null,
        category: dto.category,
        electionTier: dto.electionTier,
        formCode: dto.formCode ?? null,
        summary: dto.summary,
        contentMarkdown: dto.contentMarkdown,
        fileUrl: dto.fileUrl ?? null,
        isOfficialForm: dto.isOfficialForm,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async updateResource(
    organizationId: string,
    id: string,
    isSuperAdmin: boolean,
    dto: UpdateKnowledgeResourceDto,
  ) {
    const existing = await this.prisma.knowledgeResource.findFirst({
      where: isSuperAdmin ? { id } : { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException(`Knowledge resource '${id}' not found.`);
    }

    return this.prisma.knowledgeResource.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.titleLocal !== undefined ? { titleLocal: dto.titleLocal } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.electionTier !== undefined ? { electionTier: dto.electionTier } : {}),
        ...(dto.formCode !== undefined ? { formCode: dto.formCode } : {}),
        ...(dto.summary !== undefined ? { summary: dto.summary } : {}),
        ...(dto.contentMarkdown !== undefined ? { contentMarkdown: dto.contentMarkdown } : {}),
        ...(dto.fileUrl !== undefined ? { fileUrl: dto.fileUrl } : {}),
        ...(dto.isOfficialForm !== undefined ? { isOfficialForm: dto.isOfficialForm } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async deleteResource(
    organizationId: string,
    id: string,
    isSuperAdmin: boolean,
  ) {
    const existing = await this.prisma.knowledgeResource.findFirst({
      where: isSuperAdmin ? { id } : { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException(`Knowledge resource '${id}' not found.`);
    }

    await this.prisma.knowledgeResource.update({
      where: { id },
      data: { isActive: false },
    });

    return { deleted: true, id };
  }
}
