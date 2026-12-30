import { Body, Controller, Get, Param, Patch, Post, Query, HttpCode, BadRequestException } from "@nestjs/common";
import { UserRole, geoId, electionConfigSchema, geoNodeSchema, geoPathSchema, geoQuerySchema, GeoQuery, GeoPath } from "@rajtantra/common-types";
import { z } from "zod";
import { Public } from "../../common/decorators/public.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { GeographyService } from "./geography.service";

@Controller("geography")
export class GeographyController {
  constructor(private readonly geo: GeographyService) {}

  @Public()
  @Get("election-types")
  elections() { return this.geo.elections(); }

  @Public()
  @Get("nodes")
  nodes(@Query(new ZodValidationPipe(geoQuerySchema)) query: GeoQuery) {
    return this.geo.nodes(query);
  }

  @Public()
  @Get("nodes/:id/path")
  path(@Param("id") id: string) { return this.geo.path(id); }

  @Public()
  @HttpCode(200)
  @Post("validate-path")
  validate(@Body(new ZodValidationPipe(geoPathSchema)) body: GeoPath) {
    return this.geo.validate(body);
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Post("admin/election-types")
  createElection(@Body(new ZodValidationPipe(electionConfigSchema)) body: z.infer<typeof electionConfigSchema>) {
    return this.geo.saveElection(body);
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Patch(["admin/election-types", "admin/election-types/:id"])
  patchElection(@Param("id") id: string | undefined, @Body(new ZodValidationPipe(electionConfigSchema.omit({ code: true }).partial().extend({ id: geoId.optional() }).strict())) body: Partial<z.infer<typeof electionConfigSchema>> & { id?: string }) {
    if (id && body.id && id !== body.id) throw new BadRequestException("Conflicting IDs");
    const target = id ?? body.id;
    if (!target) throw new BadRequestException("A record ID is required");
    return this.geo.patchElection(target, body);
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Post("admin/nodes")
  createNode(@Body(new ZodValidationPipe(geoNodeSchema)) body: z.infer<typeof geoNodeSchema>) {
    return this.geo.saveNode(body);
  }

  @Roles(UserRole.SUPER_ADMIN)
  @Patch(["admin/nodes", "admin/nodes/:id"])
  patchNode(@Param("id") id: string | undefined, @Body(new ZodValidationPipe(geoNodeSchema.partial().extend({ id: geoId.optional() }).strict())) body: Partial<z.infer<typeof geoNodeSchema>> & { id?: string }) {
    if (id && body.id && id !== body.id) throw new BadRequestException("Conflicting IDs");
    const target = id ?? body.id;
    if (!target) throw new BadRequestException("A record ID is required");
    return this.geo.saveNode(body, target);
  }
}
