import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { KnowledgeCenterService } from "./knowledge-center.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  KnowledgeCategory,
  KnowledgeElectionTier,
} from "@rajtantra/common-types";

describe("KnowledgeCenterService", () => {
  let service: KnowledgeCenterService;
  let prisma: {
    knowledgeResource: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
  };

  const orgId = "org-kasba-01";

  beforeEach(async () => {
    prisma = {
      knowledgeResource: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KnowledgeCenterService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<KnowledgeCenterService>(KnowledgeCenterService);
  });

  it("should list global and tenant resources filtered by electionTier", async () => {
    prisma.knowledgeResource.findMany.mockResolvedValue([
      {
        id: "kr-01",
        title: "Form 2B Assembly Nomination",
        formCode: "FORM-2B",
        electionTier: KnowledgeElectionTier.ASSEMBLY,
      },
    ]);
    prisma.knowledgeResource.count.mockResolvedValue(1);

    const res = await service.listResources(orgId, {
      electionTier: KnowledgeElectionTier.ASSEMBLY,
      page: 1,
      limit: 50,
    });

    expect(res.resources).toHaveLength(1);
    expect(res.meta.totalRecords).toBe(1);
  });

  it("should create a custom knowledge resource", async () => {
    prisma.knowledgeResource.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => data,
    );

    const created = await service.createResource(orgId, {
      title: "Ward Rally Permission Checklist",
      category: KnowledgeCategory.PERMISSION_FORMAT,
      electionTier: KnowledgeElectionTier.MUNICIPAL_CORP,
      formCode: "MC-RALLY-01",
      summary: "Submit 48 hours prior to Returning Officer & Traffic Police.",
      contentMarkdown: "1. Attach route map\n2. Attach vehicle RC & insurance",
      isOfficialForm: true,
      sortOrder: 50,
    });

    expect(created.title).toBe("Ward Rally Permission Checklist");
    expect(created.organizationId).toBe(orgId);
  });

  it("should throw NotFoundException when updating resource outside tenant", async () => {
    prisma.knowledgeResource.findFirst.mockResolvedValue(null);
    await expect(
      service.updateResource(orgId, "kr-foreign", false, { title: "Updated" }),
    ).rejects.toThrow(NotFoundException);
  });
});
