CREATE TABLE `local_influencers` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `voterId` VARCHAR(36) NULL,
    `createdById` VARCHAR(36) NULL,
    `name` VARCHAR(150) NOT NULL,
    `marathiName` VARCHAR(150) NULL,
    `phone` VARCHAR(20) NULL,
    `category` ENUM('COMMUNITY_LEADER', 'SHG_HEAD', 'SOCIETY_SECRETARY', 'YOUTH_CLUB', 'RELIGIOUS_ELDER', 'EDUCATOR', 'BUSINESS_LEADER', 'OTHER') NOT NULL DEFAULT 'COMMUNITY_LEADER',
    `organizationName` VARCHAR(150) NULL,
    `ward` VARCHAR(50) NULL,
    `boothNumber` VARCHAR(50) NULL,
    `estimatedReach` INTEGER NOT NULL DEFAULT 50,
    `supportLeaning` ENUM('SUPPORTER', 'OPPONENT', 'DOUBTFUL', 'NEUTRAL', 'UNDECIDED') NOT NULL DEFAULT 'NEUTRAL',
    `outreachCount` INTEGER NOT NULL DEFAULT 0,
    `lastContactedAt` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `local_influencers_organizationId_boothNumber_category_idx`(`organizationId`, `boothNumber`, `category`),
    INDEX `local_influencers_organizationId_ward_idx`(`organizationId`, `ward`),
    INDEX `local_influencers_organizationId_outreachCount_idx`(`organizationId`, `outreachCount`),
    INDEX `local_influencers_organizationId_voterId_idx`(`organizationId`, `voterId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `influencer_outreach_logs` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `influencerId` VARCHAR(36) NOT NULL,
    `contactedById` VARCHAR(36) NULL,
    `contactedByName` VARCHAR(150) NOT NULL,
    `channel` ENUM('IN_PERSON_VISIT', 'PHONE_CALL', 'WHATSAPP', 'MEETING', 'EVENT_INVITE') NOT NULL DEFAULT 'IN_PERSON_VISIT',
    `sentiment` ENUM('POSITIVE', 'NEUTRAL', 'CAUTIOUS', 'UNRESPONSIVE') NOT NULL DEFAULT 'POSITIVE',
    `summary` TEXT NOT NULL,
    `nextFollowUpAt` DATETIME(3) NULL,
    `contactedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `influencer_outreach_logs_organizationId_influencerId_contact_idx`(`organizationId`, `influencerId`, `contactedAt`),
    INDEX `influencer_outreach_logs_organizationId_contactedById_idx`(`organizationId`, `contactedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `voter_objections` (
    `id` VARCHAR(36) NOT NULL,
    `objectionNumber` VARCHAR(32) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `voterId` VARCHAR(36) NULL,
    `electoralRollId` VARCHAR(36) NULL,
    `importErrorId` VARCHAR(36) NULL,
    `flaggedById` VARCHAR(36) NULL,
    `flaggedByName` VARCHAR(150) NOT NULL,
    `reviewedById` VARCHAR(36) NULL,
    `voterName` VARCHAR(150) NOT NULL,
    `epicId` VARCHAR(30) NULL,
    `boothNumber` VARCHAR(50) NULL,
    `partNo` INTEGER NULL,
    `slnoInPart` INTEGER NULL,
    `objectionType` ENUM('DUPLICATE_DUBAR', 'WRONG_EPIC', 'WRONG_BOOTH', 'SHIFTED_DECEASED', 'ADDRESS_MISMATCH') NOT NULL,
    `eciFormType` ENUM('FORM_7', 'FORM_8') NOT NULL DEFAULT 'FORM_7',
    `status` ENUM('DRAFT', 'SUBMITTED_BY_BLA', 'VERIFIED_BY_LEGAL', 'FILED_WITH_RO', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'SUBMITTED_BY_BLA',
    `reason` TEXT NOT NULL,
    `proofUrlsJson` TEXT NULL,
    `dossierBatchCode` VARCHAR(50) NULL,
    `legalRemarks` TEXT NULL,
    `filedAt` DATETIME(3) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `voter_objections_objectionNumber_key`(`objectionNumber`),
    INDEX `voter_objections_organizationId_status_objectionType_idx`(`organizationId`, `status`, `objectionType`),
    INDEX `voter_objections_organizationId_boothNumber_eciFormType_idx`(`organizationId`, `boothNumber`, `eciFormType`),
    INDEX `voter_objections_organizationId_voterId_idx`(`organizationId`, `voterId`),
    INDEX `voter_objections_organizationId_importErrorId_idx`(`organizationId`, `importErrorId`),
    INDEX `voter_objections_organizationId_dossierBatchCode_idx`(`organizationId`, `dossierBatchCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `local_influencers` ADD CONSTRAINT `local_influencers_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `local_influencers` ADD CONSTRAINT `local_influencers_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `local_influencers` ADD CONSTRAINT `local_influencers_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `influencer_outreach_logs` ADD CONSTRAINT `influencer_outreach_logs_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `influencer_outreach_logs` ADD CONSTRAINT `influencer_outreach_logs_influencerId_fkey` FOREIGN KEY (`influencerId`) REFERENCES `local_influencers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `influencer_outreach_logs` ADD CONSTRAINT `influencer_outreach_logs_contactedById_fkey` FOREIGN KEY (`contactedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `voter_objections` ADD CONSTRAINT `voter_objections_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `voter_objections` ADD CONSTRAINT `voter_objections_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `voter_objections` ADD CONSTRAINT `voter_objections_electoralRollId_fkey` FOREIGN KEY (`electoralRollId`) REFERENCES `electoral_rolls`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `voter_objections` ADD CONSTRAINT `voter_objections_importErrorId_fkey` FOREIGN KEY (`importErrorId`) REFERENCES `voter_import_errors`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `voter_objections` ADD CONSTRAINT `voter_objections_flaggedById_fkey` FOREIGN KEY (`flaggedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `voter_objections` ADD CONSTRAINT `voter_objections_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
