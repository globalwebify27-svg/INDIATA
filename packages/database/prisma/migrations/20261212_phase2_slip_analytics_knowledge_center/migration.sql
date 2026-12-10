ALTER TABLE `voter_slip_dispatches`
    MODIFY COLUMN `channel` ENUM('WHATSAPP_DIGITAL', 'SMS_DIGITAL', 'THERMAL_58MM', 'PHYSICAL_DELIVERY') NOT NULL,
    ADD COLUMN `boothNumber` VARCHAR(50) NULL,
    ADD COLUMN `batchTag` VARCHAR(50) NULL;

CREATE INDEX `voter_slip_dispatches_organizationId_dispatchedById_status_idx` ON `voter_slip_dispatches`(`organizationId`, `dispatchedById`, `status`);
CREATE INDEX `voter_slip_dispatches_organizationId_boothNumber_status_idx` ON `voter_slip_dispatches`(`organizationId`, `boothNumber`, `status`);
CREATE INDEX `voter_slip_dispatches_organizationId_channel_status_idx` ON `voter_slip_dispatches`(`organizationId`, `channel`, `status`);
CREATE INDEX `voter_slip_dispatches_organizationId_dispatchedAt_idx` ON `voter_slip_dispatches`(`organizationId`, `dispatchedAt`);

CREATE TABLE `knowledge_resources` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NULL,
    `title` VARCHAR(200) NOT NULL,
    `titleLocal` VARCHAR(200) NULL,
    `category` ENUM('ECI_FORM', 'NOMINATION_GUIDE', 'AFFIDAVIT_CHECKLIST', 'PERMISSION_FORMAT', 'MCC_RULE', 'COUNTING_RULE', 'FAQ_PLAYBOOK') NOT NULL,
    `electionTier` ENUM('ALL', 'MUNICIPAL_CORP', 'ZILLA_PARISHAD', 'ASSEMBLY', 'LOK_SABHA') NOT NULL DEFAULT 'ALL',
    `formCode` VARCHAR(40) NULL,
    `summary` VARCHAR(500) NOT NULL,
    `contentMarkdown` TEXT NOT NULL,
    `fileUrl` VARCHAR(500) NULL,
    `isOfficialForm` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 100,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `knowledge_resources_electionTier_category_isActive_idx`(`electionTier`, `category`, `isActive`),
    INDEX `knowledge_resources_organizationId_isActive_idx`(`organizationId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `knowledge_resources` ADD CONSTRAINT `knowledge_resources_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
