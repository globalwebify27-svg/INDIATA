import { Module } from "@nestjs/common";
import { NewVoterRegistrationsController } from "./new-voter-registrations.controller";
import { NewVoterRegistrationsService } from "./new-voter-registrations.service";

@Module({
  controllers: [NewVoterRegistrationsController],
  providers: [NewVoterRegistrationsService],
  exports: [NewVoterRegistrationsService],
})
export class NewVoterRegistrationsModule {}
