-- AlterTable
ALTER TABLE `voter_import_batches` ADD COLUMN `rolledBackAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `voter_roll_snapshots` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `organizationId` VARCHAR(36) NOT NULL,
    `voterId` VARCHAR(36) NOT NULL,
    `importBatchId` VARCHAR(36) NOT NULL,
    `electoralRollId` VARCHAR(36) NOT NULL,
    `entryId` VARCHAR(36) NOT NULL,
    `previousState` JSON NULL,
    `appliedState` JSON NOT NULL,
    `previousEntry` JSON NULL,
    `previousCurrentIds` JSON NOT NULL,
    `revertedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `voter_roll_snapshots_organizationId_voterId_id_idx`(`organizationId`, `voterId`, `id`),
    INDEX `voter_roll_snapshots_organizationId_importBatchId_idx`(`organizationId`, `importBatchId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contact_enrichment_batches` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `uploadedById` VARCHAR(36) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `sourceType` ENUM('CSV', 'EXCEL') NOT NULL,
    `versionNumber` INTEGER NOT NULL,
    `status` ENUM('COMPLETED', 'COMPLETED_WITH_CONFLICTS', 'ROLLED_BACK', 'FAILED') NOT NULL DEFAULT 'COMPLETED',
    `totalRows` INTEGER NOT NULL,
    `matchedRows` INTEGER NOT NULL DEFAULT 0,
    `enrichedCount` INTEGER NOT NULL DEFAULT 0,
    `conflictCount` INTEGER NOT NULL DEFAULT 0,
    `skippedCount` INTEGER NOT NULL DEFAULT 0,
    `rolledBackAt` DATETIME(3) NULL,
    `rolledBackById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `contact_enrichment_batches_organizationId_versionNumber_key`(`organizationId`, `versionNumber`),
    UNIQUE INDEX `contact_enrichment_batches_organizationId_id_key`(`organizationId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contact_enrichment_conflicts` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `batchId` VARCHAR(36) NOT NULL,
    `voterId` VARCHAR(36) NULL,
    `rowNumber` INTEGER NOT NULL,
    `incomingName` VARCHAR(150) NULL,
    `incomingEpicId` VARCHAR(30) NULL,
    `incomingPhone` VARCHAR(20) NOT NULL,
    `incomingWhatsapp` VARCHAR(20) NULL,
    `incomingEmail` VARCHAR(120) NULL,
    `incomingBooth` VARCHAR(50) NULL,
    `conflictType` ENUM('PHONE_MISMATCH', 'NAME_MISMATCH', 'SHARED_PHONE_CONFLICT', 'AMBIGUOUS_MATCH') NOT NULL,
    `fieldName` VARCHAR(30) NOT NULL,
    `existingValue` VARCHAR(191) NULL,
    `incomingValue` VARCHAR(191) NULL,
    `candidateMatchesJson` JSON NULL,
    `status` ENUM('PENDING', 'KEPT_EXISTING', 'ACCEPTED_INCOMING', 'SAVED_AS_ALTERNATE', 'DISMISSED') NOT NULL DEFAULT 'PENDING',
    `resolvedById` VARCHAR(36) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `contact_enrichment_conflicts_organizationId_batchId_status_idx`(`organizationId`, `batchId`, `status`),
    INDEX `contact_enrichment_conflicts_organizationId_status_idx`(`organizationId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contact_enrichment_mutations` (
    `id` VARCHAR(36) NOT NULL,
    `sequence` INTEGER NOT NULL AUTO_INCREMENT,
    `organizationId` VARCHAR(36) NOT NULL,
    `batchId` VARCHAR(36) NOT NULL,
    `voterId` VARCHAR(36) NOT NULL,
    `fieldName` VARCHAR(40) NOT NULL,
    `previousValue` TEXT NULL,
    `newValue` TEXT NULL,
    `revertedAt` DATETIME(3) NULL,
    `skipped` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `contact_enrichment_mutations_sequence_key`(`sequence`),
    INDEX `contact_enrichment_mutations_organizationId_batchId_idx`(`organizationId`, `batchId`),
    INDEX `contact_enrichment_mutations_organizationId_voterId_fieldNam_idx`(`organizationId`, `voterId`, `fieldName`, `sequence`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `voter_roll_snapshots` ADD CONSTRAINT `voter_roll_snapshots_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `voter_roll_snapshots` ADD CONSTRAINT `voter_roll_snapshots_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `voter_roll_snapshots` ADD CONSTRAINT `voter_roll_snapshots_importBatchId_fkey` FOREIGN KEY (`importBatchId`) REFERENCES `voter_import_batches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `voter_roll_snapshots` ADD CONSTRAINT `voter_roll_snapshots_electoralRollId_fkey` FOREIGN KEY (`electoralRollId`) REFERENCES `electoral_rolls`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_enrichment_batches` ADD CONSTRAINT `contact_enrichment_batches_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_enrichment_conflicts` ADD CONSTRAINT `contact_enrichment_conflicts_organizationId_batchId_fkey` FOREIGN KEY (`organizationId`, `batchId`) REFERENCES `contact_enrichment_batches`(`organizationId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_enrichment_conflicts` ADD CONSTRAINT `contact_enrichment_conflicts_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_enrichment_mutations` ADD CONSTRAINT `contact_enrichment_mutations_organizationId_batchId_fkey` FOREIGN KEY (`organizationId`, `batchId`) REFERENCES `contact_enrichment_batches`(`organizationId`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_enrichment_mutations` ADD CONSTRAINT `contact_enrichment_mutations_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
