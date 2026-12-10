CREATE TABLE `campaign_expense_configs` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `electionTier` VARCHAR(40) NOT NULL DEFAULT 'ASSEMBLY',
    `statutoryLimitInr` DECIMAL(14, 2) NOT NULL DEFAULT 4000000.00,
    `alertThresholdPct` INTEGER NOT NULL DEFAULT 80,
    `bankAccountLast4` VARCHAR(10) NULL,
    `roSubmissionDesk` VARCHAR(150) NULL,
    `alertTriggeredAt` DATETIME(3) NULL,
    `updatedById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `campaign_expense_configs_organizationId_key`(`organizationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `campaign_expense_entries` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `category` ENUM('RALLY_STAGE', 'BANNERS_POSTERS', 'VEHICLES_FUEL', 'SOCIAL_MEDIA_ADS', 'PRINT_PAMPHLETS', 'OFFICE_BOOTH_OPS', 'REFRESHMENTS', 'OTHER') NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `vendorName` VARCHAR(150) NOT NULL,
    `amountInr` DECIMAL(12, 2) NOT NULL,
    `expenseDate` DATE NOT NULL,
    `paymentMode` ENUM('ELECTION_BANK_ACCOUNT', 'UPI', 'CHEQUE', 'CASH_PETTY') NOT NULL DEFAULT 'ELECTION_BANK_ACCOUNT',
    `invoiceNumber` VARCHAR(80) NULL,
    `receiptUrl` VARCHAR(500) NULL,
    `mccApproved` BOOLEAN NOT NULL DEFAULT true,
    `boothNumber` VARCHAR(50) NULL,
    `notes` VARCHAR(500) NULL,
    `approvalStatus` ENUM('RECORDED', 'VERIFIED_FOR_ECI', 'FLAGGED_MCC') NOT NULL DEFAULT 'RECORDED',
    `loggedById` VARCHAR(36) NULL,
    `loggedByName` VARCHAR(150) NOT NULL,
    `verifiedById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cee_org_date_idx`(`organizationId`, `expenseDate`),
    INDEX `cee_org_cat_idx`(`organizationId`, `category`),
    INDEX `cee_org_status_idx`(`organizationId`, `approvalStatus`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `dpdp_compliance_settings` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `encryptionStandard` VARCHAR(60) NOT NULL DEFAULT 'AES-256-GCM / TLS 1.3',
    `maskPhoneInExports` BOOLEAN NOT NULL DEFAULT true,
    `requireConsentForSurveys` BOOLEAN NOT NULL DEFAULT true,
    `retentionDaysPostPoll` INTEGER NOT NULL DEFAULT 180,
    `dpoName` VARCHAR(150) NOT NULL,
    `dpoEmail` VARCHAR(150) NOT NULL,
    `dpoPhone` VARCHAR(20) NULL,
    `privacyNoticeText` TEXT NOT NULL,
    `lastSecurityAuditAt` DATETIME(3) NULL,
    `updatedById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `dpdp_compliance_settings_organizationId_key`(`organizationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `dpdp_consent_request_logs` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `requestType` ENUM('CONSENT_CAPTURE', 'DATA_ACCESS_EXPORT', 'DATA_CORRECTION', 'DATA_ERASURE', 'CONSENT_WITHDRAWAL') NOT NULL,
    `citizenName` VARCHAR(150) NOT NULL,
    `epicId` VARCHAR(30) NULL,
    `phoneMasked` VARCHAR(25) NULL,
    `purposeLabel` VARCHAR(150) NOT NULL,
    `status` ENUM('GRANTED', 'PENDING_REVIEW', 'COMPLETED', 'REJECTED') NOT NULL DEFAULT 'PENDING_REVIEW',
    `resolutionNotes` VARCHAR(500) NULL,
    `recordedById` VARCHAR(36) NULL,
    `recordedByName` VARCHAR(150) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `dcrl_org_type_crt_idx`(`organizationId`, `requestType`, `createdAt`),
    INDEX `dcrl_org_status_idx`(`organizationId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `campaign_expense_configs` ADD CONSTRAINT `campaign_expense_configs_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `campaign_expense_configs` ADD CONSTRAINT `campaign_expense_configs_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `campaign_expense_entries` ADD CONSTRAINT `campaign_expense_entries_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `campaign_expense_entries` ADD CONSTRAINT `campaign_expense_entries_loggedById_fkey` FOREIGN KEY (`loggedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `campaign_expense_entries` ADD CONSTRAINT `campaign_expense_entries_verifiedById_fkey` FOREIGN KEY (`verifiedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `dpdp_compliance_settings` ADD CONSTRAINT `dpdp_compliance_settings_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `dpdp_compliance_settings` ADD CONSTRAINT `dpdp_compliance_settings_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `dpdp_consent_request_logs` ADD CONSTRAINT `dpdp_consent_request_logs_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `dpdp_consent_request_logs` ADD CONSTRAINT `dpdp_consent_request_logs_recordedById_fkey` FOREIGN KEY (`recordedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
