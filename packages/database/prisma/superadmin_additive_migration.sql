-- AlterTable
ALTER TABLE `organizations` ADD COLUMN `aiCreditsPool` INTEGER NOT NULL DEFAULT 50000,
    ADD COLUMN `aiCreditsUsed` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `aiDailyLimit` INTEGER NOT NULL DEFAULT 1000,
    ADD COLUMN `aiTokensUsed` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `knowledge_resources` MODIFY `category` ENUM('ECI_FORM', 'NOMINATION_GUIDE', 'AFFIDAVIT_CHECKLIST', 'PERMISSION_FORMAT', 'MCC_RULE', 'COUNTING_RULE', 'FAQ_PLAYBOOK', 'BLOG_ARTICLE') NOT NULL;

-- CreateTable
CREATE TABLE `organization_channel_configs` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `whatsappEnabled` BOOLEAN NOT NULL DEFAULT true,
    `smsEnabled` BOOLEAN NOT NULL DEFAULT true,
    `voiceEnabled` BOOLEAN NOT NULL DEFAULT true,
    `whatsappCredits` INTEGER NOT NULL DEFAULT 142500,
    `smsCredits` INTEGER NOT NULL DEFAULT 88200,
    `voiceMinutes` INTEGER NOT NULL DEFAULT 24000,
    `totalBalanceInr` INTEGER NOT NULL DEFAULT 42500,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `organization_channel_configs_organizationId_key`(`organizationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaign_records` (
    `id` VARCHAR(64) NOT NULL,
    `organizationId` VARCHAR(64) NOT NULL,
    `name` VARCHAR(220) NOT NULL,
    `channel` VARCHAR(32) NOT NULL,
    `campaignType` VARCHAR(100) NOT NULL,
    `targetAudience` VARCHAR(255) NOT NULL,
    `recipientCount` INTEGER NOT NULL DEFAULT 0,
    `deliveredCount` INTEGER NOT NULL DEFAULT 0,
    `readCount` INTEGER NOT NULL DEFAULT 0,
    `answeredCount` INTEGER NOT NULL DEFAULT 0,
    `failedCount` INTEGER NOT NULL DEFAULT 0,
    `callDurationSeconds` INTEGER NULL,
    `status` VARCHAR(32) NOT NULL,
    `scheduledTime` VARCHAR(80) NOT NULL,
    `createdDate` VARCHAR(32) NOT NULL,
    `messageTemplate` TEXT NOT NULL,
    `estimatedCostCredits` INTEGER NOT NULL DEFAULT 0,
    `estimatedCostInr` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `boothsJson` TEXT NULL,
    `language` VARCHAR(64) NULL,
    `voiceModel` VARCHAR(120) NULL,
    `createdById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `campaign_records_organizationId_channel_idx`(`organizationId`, `channel`),
    INDEX `campaign_records_channel_status_idx`(`channel`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaign_quota_requests` (
    `id` VARCHAR(48) NOT NULL,
    `organizationId` VARCHAR(64) NOT NULL,
    `candidateName` VARCHAR(150) NOT NULL,
    `constituencyName` VARCHAR(180) NOT NULL,
    `requestType` VARCHAR(32) NOT NULL,
    `planName` VARCHAR(150) NOT NULL,
    `whatsappCredits` INTEGER NOT NULL DEFAULT 0,
    `smsCredits` INTEGER NOT NULL DEFAULT 0,
    `voiceCredits` INTEGER NOT NULL DEFAULT 0,
    `estimatedAmountInr` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `remarks` TEXT NULL,
    `status` VARCHAR(40) NOT NULL DEFAULT 'PENDING_SUPER_ADMIN',
    `approvedBy` VARCHAR(150) NULL,
    `decisionAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `campaign_quota_requests_organizationId_status_idx`(`organizationId`, `status`),
    INDEX `campaign_quota_requests_requestType_status_idx`(`requestType`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subscription_plans` (
    `id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(48) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `category` VARCHAR(32) NOT NULL,
    `planType` ENUM('TRIAL_5D', 'OFFICE_1M', 'OFFICE_6M', 'OFFICE_12M', 'ELECTION_MODULE') NOT NULL,
    `durationDays` INTEGER NOT NULL DEFAULT 30,
    `priceInr` DECIMAL(12, 2) NOT NULL,
    `maxKaryakartas` INTEGER NOT NULL DEFAULT 250,
    `aiIncluded` BOOLEAN NOT NULL DEFAULT false,
    `aiCreditsPool` INTEGER NOT NULL DEFAULT 0,
    `aiSeatsLimit` INTEGER NOT NULL DEFAULT 0,
    `featuresJson` TEXT NOT NULL,
    `isPopular` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 10,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `subscription_plans_code_key`(`code`),
    INDEX `subscription_plans_category_isActive_idx`(`category`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `system_platform_settings` (
    `id` VARCHAR(36) NOT NULL,
    `section` VARCHAR(48) NOT NULL,
    `settingKey` VARCHAR(100) NOT NULL,
    `valueEncrypted` TEXT NOT NULL,
    `isSecret` BOOLEAN NOT NULL DEFAULT false,
    `description` VARCHAR(255) NULL,
    `updatedById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `system_platform_settings_settingKey_key`(`settingKey`),
    INDEX `system_platform_settings_section_idx`(`section`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_notification_jobs` (
    `id` VARCHAR(36) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `body` TEXT NOT NULL,
    `notificationType` VARCHAR(60) NOT NULL,
    `priority` VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
    `targetScope` VARCHAR(40) NOT NULL DEFAULT 'ALL',
    `targetIdsJson` TEXT NULL,
    `channelsJson` TEXT NOT NULL,
    `scheduleType` VARCHAR(24) NOT NULL DEFAULT 'IMMEDIATE',
    `scheduledAt` DATETIME(3) NULL,
    `cronExpression` VARCHAR(80) NULL,
    `timezone` VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
    `status` VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
    `nextRunAt` DATETIME(3) NULL,
    `lastRunAt` DATETIME(3) NULL,
    `createdById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `platform_notification_jobs_status_scheduleType_idx`(`status`, `scheduleType`),
    INDEX `platform_notification_jobs_notificationType_idx`(`notificationType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification_rule_matrix` (
    `id` VARCHAR(36) NOT NULL,
    `key` VARCHAR(64) NOT NULL,
    `matrixJson` TEXT NOT NULL,
    `quietHoursEnabled` BOOLEAN NOT NULL DEFAULT false,
    `quietHoursStart` VARCHAR(10) NOT NULL DEFAULT '22:00',
    `quietHoursEnd` VARCHAR(10) NOT NULL DEFAULT '07:00',
    `dailyPushCap` INTEGER NOT NULL DEFAULT 10,
    `dailyEmailCap` INTEGER NOT NULL DEFAULT 5,
    `killPush` BOOLEAN NOT NULL DEFAULT false,
    `killEmail` BOOLEAN NOT NULL DEFAULT false,
    `criticalOverrideQuietHours` BOOLEAN NOT NULL DEFAULT true,
    `updatedById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `notification_rule_matrix_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_notification_templates` (
    `id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(80) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `notificationType` VARCHAR(60) NOT NULL,
    `channel` ENUM('IN_APP_PUSH', 'EMAIL') NOT NULL,
    `language` VARCHAR(10) NOT NULL DEFAULT 'en',
    `subject` VARCHAR(220) NULL,
    `body` TEXT NOT NULL,
    `variablesJson` TEXT NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `updatedById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `platform_notification_templates_notificationType_channel_idx`(`notificationType`, `channel`),
    UNIQUE INDEX `pnt_code_lang_key`(`code`, `language`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification_delivery_logs` (
    `id` VARCHAR(36) NOT NULL,
    `jobId` VARCHAR(36) NULL,
    `channel` ENUM('IN_APP_PUSH', 'EMAIL') NOT NULL,
    `recipientUserId` VARCHAR(36) NULL,
    `recipientName` VARCHAR(150) NULL,
    `recipientTarget` VARCHAR(180) NOT NULL,
    `recipientRole` VARCHAR(40) NOT NULL,
    `notificationType` VARCHAR(60) NOT NULL,
    `status` VARCHAR(40) NOT NULL,
    `errorMessage` TEXT NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notification_delivery_logs_jobId_status_idx`(`jobId`, `status`),
    INDEX `notification_delivery_logs_channel_sentAt_idx`(`channel`, `sentAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `organization_channel_configs` ADD CONSTRAINT `organization_channel_configs_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notification_delivery_logs` ADD CONSTRAINT `notification_delivery_logs_jobId_fkey` FOREIGN KEY (`jobId`) REFERENCES `platform_notification_jobs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

