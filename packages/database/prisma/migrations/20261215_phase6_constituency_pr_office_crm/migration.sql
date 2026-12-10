CREATE TABLE `government_schemes` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NULL,
    `schemeCode` VARCHAR(40) NOT NULL,
    `name` VARCHAR(180) NOT NULL,
    `nameLocal` VARCHAR(180) NULL,
    `department` VARCHAR(120) NOT NULL,
    `benefitSummary` VARCHAR(255) NOT NULL,
    `minAge` INTEGER NULL,
    `maxAge` INTEGER NULL,
    `targetGender` VARCHAR(15) NULL,
    `maxAnnualIncomeInr` INTEGER NULL,
    `occupationKeywords` VARCHAR(255) NULL,
    `requiredDocsJson` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `gs_org_active_idx`(`organizationId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `scheme_beneficiary_matches` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `schemeId` VARCHAR(36) NOT NULL,
    `voterId` VARCHAR(36) NOT NULL,
    `voterName` VARCHAR(150) NOT NULL,
    `voterPhone` VARCHAR(20) NULL,
    `boothNumber` VARCHAR(50) NULL,
    `ward` VARCHAR(50) NULL,
    `age` INTEGER NULL,
    `gender` VARCHAR(10) NULL,
    `occupation` VARCHAR(100) NULL,
    `annualIncomeInr` INTEGER NULL,
    `matchScore` INTEGER NOT NULL DEFAULT 85,
    `matchReasons` VARCHAR(255) NOT NULL,
    `status` ENUM('ELIGIBLE_UNAPPLIED', 'DOCUMENTS_COLLECTED', 'APPLIED', 'BENEFIT_SANCTIONED', 'REJECTED') NOT NULL DEFAULT 'ELIGIBLE_UNAPPLIED',
    `applicationRefNo` VARCHAR(80) NULL,
    `handledById` VARCHAR(36) NULL,
    `handledByName` VARCHAR(150) NULL,
    `notes` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `sbm_org_sch_status_idx`(`organizationId`, `schemeId`, `status`),
    INDEX `sbm_org_booth_idx`(`organizationId`, `boothNumber`),
    UNIQUE INDEX `sbm_org_scheme_voter_key`(`organizationId`, `schemeId`, `voterId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `constituency_grievances` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `grievanceNumber` VARCHAR(40) NOT NULL,
    `voterId` VARCHAR(36) NULL,
    `citizenName` VARCHAR(150) NOT NULL,
    `citizenPhone` VARCHAR(20) NOT NULL,
    `epicId` VARCHAR(30) NULL,
    `ward` VARCHAR(80) NULL,
    `boothNumber` VARCHAR(50) NULL,
    `category` VARCHAR(100) NOT NULL,
    `subject` VARCHAR(200) NOT NULL,
    `description` TEXT NOT NULL,
    `departmentName` VARCHAR(150) NULL,
    `officialName` VARCHAR(150) NULL,
    `officialDesignation` VARCHAR(120) NULL,
    `officialPhone` VARCHAR(20) NULL,
    `officialRefNo` VARCHAR(80) NULL,
    `forwardedAt` DATETIME(3) NULL,
    `status` ENUM('OPEN', 'FORWARDED_TO_OFFICIAL', 'IN_PROGRESS', 'RESOLVED', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    `resolutionSummary` TEXT NULL,
    `resolvedAt` DATETIME(3) NULL,
    `autoSmsSent` BOOLEAN NOT NULL DEFAULT false,
    `smsNotificationText` TEXT NULL,
    `smsSentAt` DATETIME(3) NULL,
    `notifyChannel` ENUM('SMS', 'WHATSAPP', 'BOTH') NOT NULL DEFAULT 'SMS',
    `handledById` VARCHAR(36) NULL,
    `handledByName` VARCHAR(150) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cg_org_stat_crt_idx`(`organizationId`, `status`, `createdAt`),
    INDEX `cg_org_dept_idx`(`organizationId`, `departmentName`),
    UNIQUE INDEX `cg_org_gno_key`(`organizationId`, `grievanceNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `government_schemes` ADD CONSTRAINT `gs_orgId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `scheme_beneficiary_matches` ADD CONSTRAINT `sbm_orgId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `scheme_beneficiary_matches` ADD CONSTRAINT `sbm_schemeId_fkey` FOREIGN KEY (`schemeId`) REFERENCES `government_schemes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `scheme_beneficiary_matches` ADD CONSTRAINT `sbm_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `scheme_beneficiary_matches` ADD CONSTRAINT `sbm_handledById_fkey` FOREIGN KEY (`handledById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `constituency_grievances` ADD CONSTRAINT `cg_orgId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `constituency_grievances` ADD CONSTRAINT `cg_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `constituency_grievances` ADD CONSTRAINT `cg_handledById_fkey` FOREIGN KEY (`handledById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
