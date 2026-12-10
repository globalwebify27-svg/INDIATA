CREATE TABLE `constituencies` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `acNo` INTEGER NOT NULL,
    `pcNo` INTEGER NULL,
    `name` VARCHAR(150) NOT NULL,
    `nameLocal` VARCHAR(150) NULL,
    `state` VARCHAR(80) NOT NULL DEFAULT 'Maharashtra',
    `district` VARCHAR(100) NOT NULL,
    `electionType` VARCHAR(40) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `constituencies_organizationId_idx`(`organizationId`),
    UNIQUE INDEX `constituencies_organizationId_acNo_electionType_key`(`organizationId`, `acNo`, `electionType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `electoral_rolls` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `constituencyId` VARCHAR(36) NOT NULL,
    `rollName` VARCHAR(150) NOT NULL,
    `editionCode` VARCHAR(50) NOT NULL,
    `revisionYear` INTEGER NOT NULL,
    `isCurrent` BOOLEAN NOT NULL DEFAULT true,
    `status` ENUM('DRAFT', 'ACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `totalEntries` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `electoral_rolls_organizationId_isCurrent_status_idx`(`organizationId`, `isCurrent`, `status`),
    INDEX `electoral_rolls_constituencyId_idx`(`constituencyId`),
    UNIQUE INDEX `electoral_rolls_organizationId_constituencyId_editionCode_key`(`organizationId`, `constituencyId`, `editionCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `polling_booths`
    MODIFY COLUMN `boothName` VARCHAR(255) NOT NULL,
    ADD COLUMN `boothNameMarathi` VARCHAR(255) NULL,
    ADD COLUMN `acNo` INTEGER NULL,
    ADD COLUMN `constituencyId` VARCHAR(36) NULL;

CREATE INDEX `polling_booths_organizationId_constituencyId_acNo_idx` ON `polling_booths`(`organizationId`, `constituencyId`, `acNo`);
CREATE INDEX `polling_booths_organizationId_partNumber_idx` ON `polling_booths`(`organizationId`, `partNumber`);

ALTER TABLE `voters`
    MODIFY COLUMN `epicId` VARCHAR(30) NULL,
    ADD COLUMN `firstName` VARCHAR(100) NULL,
    ADD COLUMN `firstNameLocal` VARCHAR(100) NULL,
    ADD COLUMN `lastName` VARCHAR(100) NULL,
    ADD COLUMN `lastNameLocal` VARCHAR(100) NULL,
    ADD COLUMN `relativeNameLocal` VARCHAR(150) NULL,
    ADD COLUMN `relativeLastName` VARCHAR(100) NULL,
    ADD COLUMN `relativeLastNameLocal` VARCHAR(100) NULL,
    ADD COLUMN `marathiAddress` TEXT NULL,
    ADD COLUMN `constituencyId` VARCHAR(36) NULL;

CREATE INDEX `voters_organizationId_boothNumber_serialNumber_idx` ON `voters`(`organizationId`, `boothNumber`, `serialNumber`);
CREATE INDEX `voters_organizationId_serialNumber_idx` ON `voters`(`organizationId`, `serialNumber`);
CREATE INDEX `voters_organizationId_isVisited_idx` ON `voters`(`organizationId`, `isVisited`);
CREATE INDEX `voters_organizationId_boothNumber_houseNo_idx` ON `voters`(`organizationId`, `boothNumber`, `houseNo`);
CREATE INDEX `voters_organizationId_lastName_boothNumber_idx` ON `voters`(`organizationId`, `lastName`, `boothNumber`);
CREATE INDEX `voters_organizationId_ward_classification_idx` ON `voters`(`organizationId`, `ward`, `classification`);
CREATE INDEX `voters_organizationId_age_idx` ON `voters`(`organizationId`, `age`);
CREATE INDEX `voters_organizationId_name_idx` ON `voters`(`organizationId`, `name`);
CREATE INDEX `voters_organizationId_constituencyId_idx` ON `voters`(`organizationId`, `constituencyId`);
CREATE INDEX `voters_organizationId_assignedKaryakartaId_idx` ON `voters`(`organizationId`, `assignedKaryakartaId`);

CREATE TABLE `voter_import_batches` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `electoralRollId` VARCHAR(36) NOT NULL,
    `uploadedById` VARCHAR(36) NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `sheetName` VARCHAR(100) NULL,
    `totalRows` INTEGER NOT NULL DEFAULT 0,
    `processedRows` INTEGER NOT NULL DEFAULT 0,
    `insertedCount` INTEGER NOT NULL DEFAULT 0,
    `updatedCount` INTEGER NOT NULL DEFAULT 0,
    `warningCount` INTEGER NOT NULL DEFAULT 0,
    `errorCount` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'COMPLETED_WITH_WARNINGS', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `voter_import_batches_organizationId_status_createdAt_idx`(`organizationId`, `status`, `createdAt`),
    INDEX `voter_import_batches_electoralRollId_idx`(`electoralRollId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `electoral_roll_entries` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `electoralRollId` VARCHAR(36) NOT NULL,
    `voterId` VARCHAR(36) NOT NULL,
    `boothId` VARCHAR(36) NULL,
    `importBatchId` VARCHAR(36) NULL,
    `acNo` INTEGER NOT NULL,
    `partNo` INTEGER NOT NULL,
    `slnoInPart` INTEGER NOT NULL,
    `sectionNo` INTEGER NULL,
    `sourceRowNumber` INTEGER NULL,
    `isCurrent` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `electoral_roll_entries_organizationId_electoralRollId_partNo_idx`(`organizationId`, `electoralRollId`, `partNo`, `slnoInPart`),
    INDEX `electoral_roll_entries_organizationId_voterId_isCurrent_idx`(`organizationId`, `voterId`, `isCurrent`),
    INDEX `electoral_roll_entries_organizationId_importBatchId_idx`(`organizationId`, `importBatchId`),
    INDEX `electoral_roll_entries_boothId_idx`(`boothId`),
    UNIQUE INDEX `electoral_roll_entries_electoralRollId_acNo_partNo_slnoInPar_key`(`electoralRollId`, `acNo`, `partNo`, `slnoInPart`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `voter_import_errors` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `importBatchId` VARCHAR(36) NOT NULL,
    `sourceRowNumber` INTEGER NOT NULL,
    `epicId` VARCHAR(30) NULL,
    `partNo` INTEGER NULL,
    `slnoInPart` INTEGER NULL,
    `severity` ENUM('WARNING', 'ERROR') NOT NULL DEFAULT 'WARNING',
    `errorCode` VARCHAR(60) NOT NULL,
    `fieldName` VARCHAR(80) NULL,
    `rawValue` VARCHAR(255) NULL,
    `message` TEXT NOT NULL,
    `resolution` ENUM('OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'IGNORED') NOT NULL DEFAULT 'OPEN',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `voter_import_errors_organizationId_importBatchId_resolution_idx`(`organizationId`, `importBatchId`, `resolution`),
    INDEX `voter_import_errors_importBatchId_severity_idx`(`importBatchId`, `severity`),
    INDEX `voter_import_errors_organizationId_errorCode_idx`(`organizationId`, `errorCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `constituencies` ADD CONSTRAINT `constituencies_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `electoral_rolls` ADD CONSTRAINT `electoral_rolls_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `electoral_rolls` ADD CONSTRAINT `electoral_rolls_constituencyId_fkey` FOREIGN KEY (`constituencyId`) REFERENCES `constituencies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `polling_booths` ADD CONSTRAINT `polling_booths_constituencyId_fkey` FOREIGN KEY (`constituencyId`) REFERENCES `constituencies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `voters` ADD CONSTRAINT `voters_constituencyId_fkey` FOREIGN KEY (`constituencyId`) REFERENCES `constituencies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `electoral_roll_entries` ADD CONSTRAINT `electoral_roll_entries_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `electoral_roll_entries` ADD CONSTRAINT `electoral_roll_entries_electoralRollId_fkey` FOREIGN KEY (`electoralRollId`) REFERENCES `electoral_rolls`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `electoral_roll_entries` ADD CONSTRAINT `electoral_roll_entries_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `electoral_roll_entries` ADD CONSTRAINT `electoral_roll_entries_boothId_fkey` FOREIGN KEY (`boothId`) REFERENCES `polling_booths`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `electoral_roll_entries` ADD CONSTRAINT `electoral_roll_entries_importBatchId_fkey` FOREIGN KEY (`importBatchId`) REFERENCES `voter_import_batches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `voter_import_batches` ADD CONSTRAINT `voter_import_batches_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `voter_import_batches` ADD CONSTRAINT `voter_import_batches_electoralRollId_fkey` FOREIGN KEY (`electoralRollId`) REFERENCES `electoral_rolls`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `voter_import_batches` ADD CONSTRAINT `voter_import_batches_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `voter_import_errors` ADD CONSTRAINT `voter_import_errors_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `voter_import_errors` ADD CONSTRAINT `voter_import_errors_importBatchId_fkey` FOREIGN KEY (`importBatchId`) REFERENCES `voter_import_batches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
