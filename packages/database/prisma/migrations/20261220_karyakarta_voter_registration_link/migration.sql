-- AlterTable: Track originating registration link code on Form 6 applications
ALTER TABLE `new_voter_registrations`
    ADD COLUMN `registrationLinkCode` VARCHAR(48) NULL,
    ADD INDEX `nvr_org_submitter_idx`(`organizationId`, `submittedByUserId`);

-- CreateTable: Unique per-Karyakarta trackable registration links
CREATE TABLE IF NOT EXISTS `karyakarta_voter_registration_links` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `userId` VARCHAR(36) NOT NULL,
    `code` VARCHAR(48) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `karyakarta_voter_registration_links_userId_key`(`userId`),
    UNIQUE INDEX `karyakarta_voter_registration_links_code_key`(`code`),
    INDEX `karyakarta_voter_registration_links_organizationId_userId_idx`(`organizationId`, `userId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `karyakarta_voter_registration_links_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `karyakarta_voter_registration_links_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
