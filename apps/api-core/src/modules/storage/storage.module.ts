import { Global, Module, Controller, Post, UploadedFile, Body, UseGuards, UseInterceptors, BadRequestException } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { UserRole } from "@rajtantra/common-types";
import { Roles } from "../../common/decorators/roles.decorator";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { StorageService, MultipartFile, uploadLimit } from "./storage.service";

@Controller("storage")
@UseGuards(TenantIsolationGuard)
class StorageController {
  constructor(private readonly storage: StorageService) {}
  @Post("upload")
  @Roles(UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: uploadLimit, files: 1 } }))
  async upload(@TenantId() org: string, @Body("folder") folder: string, @UploadedFile() file?: MultipartFile, @Body("preserveFormat") preserveFormat?: string) {
    if (!org || !["voters", "branding", "symbols"].includes(folder)) throw new BadRequestException("Select an organization and upload folder.");
    return this.storage.upload(file, `orgs/${org}/${folder}`, { preserveFormat: preserveFormat === "true" });
  }
}
@Global()
@Module({ controllers: [StorageController], providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
