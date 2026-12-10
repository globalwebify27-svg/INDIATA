CREATE TABLE `booth_queue_status_logs` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `boothId` VARCHAR(36) NOT NULL,
    `boothNumber` VARCHAR(50) NOT NULL,
    `queueLevel` ENUM('NO_QUEUE', 'LOW', 'MEDIUM', 'HEAVY') NOT NULL DEFAULT 'LOW',
    `estimatedWaitMins` INTEGER NOT NULL DEFAULT 5,
    `crowdNotes` VARCHAR(255) NULL,
    `reportedById` VARCHAR(36) NULL,
    `reportedByName` VARCHAR(150) NOT NULL,
    `autoAlertTriggered` BOOLEAN NOT NULL DEFAULT false,
    `notifiedSupportersCount` INTEGER NOT NULL DEFAULT 0,
    `recordedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `bqsl_org_booth_rec_idx`(`organizationId`, `boothNumber`, `recordedAt`),
    INDEX `bqsl_org_lvl_rec_idx`(`organizationId`, `queueLevel`, `recordedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `supporter_queue_alerts` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `queueLogId` VARCHAR(36) NULL,
    `boothNumber` VARCHAR(50) NOT NULL,
    `channel` ENUM('WHATSAPP', 'SMS') NOT NULL DEFAULT 'WHATSAPP',
    `targetSegment` VARCHAR(60) NOT NULL,
    `recipientCount` INTEGER NOT NULL DEFAULT 0,
    `messageText` TEXT NOT NULL,
    `sampleRecipientsJson` TEXT NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `supporter_queue_alerts_organizationId_boothNumber_sentAt_idx`(`organizationId`, `boothNumber`, `sentAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `turnout_war_room_alerts` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `boothNumber` VARCHAR(50) NOT NULL,
    `boothName` VARCHAR(255) NOT NULL,
    `checkpointLabel` VARCHAR(50) NOT NULL,
    `actualTurnoutPct` DECIMAL(5, 2) NOT NULL,
    `expectedTurnoutPct` DECIMAL(5, 2) NOT NULL,
    `gapPct` DECIMAL(5, 2) NOT NULL,
    `status` ENUM('OPEN', 'DISPATCHED_VEHICLES', 'RESOLVED') NOT NULL DEFAULT 'OPEN',
    `vehiclesDispatched` INTEGER NOT NULL DEFAULT 0,
    `actionNotes` TEXT NULL,
    `resolvedById` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `turnout_war_room_alerts_organizationId_status_createdAt_idx`(`organizationId`, `status`, `createdAt`),
    INDEX `turnout_war_room_alerts_organizationId_boothNumber_idx`(`organizationId`, `boothNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `candidate_briefing_cards` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `wardCode` VARCHAR(80) NOT NULL,
    `areaName` VARCHAR(150) NOT NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `radiusMeters` INTEGER NOT NULL DEFAULT 500,
    `totalVoters` INTEGER NOT NULL DEFAULT 0,
    `householdsCount` INTEGER NOT NULL DEFAULT 0,
    `firstTimeYouthCount` INTEGER NOT NULL DEFAULT 0,
    `seniorCitizensCount` INTEGER NOT NULL DEFAULT 0,
    `topIssueCategory` VARCHAR(100) NOT NULL,
    `topIssueSharePct` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `issueBreakdownJson` TEXT NOT NULL,
    `briefingSummary` TEXT NOT NULL,
    `lastTriggeredAt` DATETIME(3) NULL,
    `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `candidate_briefing_cards_organizationId_topIssueSharePct_idx`(`organizationId`, `topIssueSharePct`),
    UNIQUE INDEX `candidate_briefing_cards_organizationId_wardCode_key`(`organizationId`, `wardCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `briefing_notification_logs` (
    `id` VARCHAR(36) NOT NULL,
    `organizationId` VARCHAR(36) NOT NULL,
    `briefingCardId` VARCHAR(36) NOT NULL,
    `candidateUserId` VARCHAR(36) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `distanceMeters` INTEGER NULL,
    `messageText` TEXT NOT NULL,
    `triggeredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `bnl_org_card_trig_idx`(`organizationId`, `briefingCardId`, `triggeredAt`),
    INDEX `briefing_notification_logs_organizationId_candidateUserId_idx`(`organizationId`, `candidateUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `booth_queue_status_logs` ADD CONSTRAINT `booth_queue_status_logs_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `booth_queue_status_logs` ADD CONSTRAINT `booth_queue_status_logs_boothId_fkey` FOREIGN KEY (`boothId`) REFERENCES `polling_booths`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `booth_queue_status_logs` ADD CONSTRAINT `booth_queue_status_logs_reportedById_fkey` FOREIGN KEY (`reportedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `supporter_queue_alerts` ADD CONSTRAINT `supporter_queue_alerts_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `supporter_queue_alerts` ADD CONSTRAINT `supporter_queue_alerts_queueLogId_fkey` FOREIGN KEY (`queueLogId`) REFERENCES `booth_queue_status_logs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `turnout_war_room_alerts` ADD CONSTRAINT `turnout_war_room_alerts_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `turnout_war_room_alerts` ADD CONSTRAINT `turnout_war_room_alerts_resolvedById_fkey` FOREIGN KEY (`resolvedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `candidate_briefing_cards` ADD CONSTRAINT `candidate_briefing_cards_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `briefing_notification_logs` ADD CONSTRAINT `briefing_notification_logs_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `briefing_notification_logs` ADD CONSTRAINT `briefing_notification_logs_briefingCardId_fkey` FOREIGN KEY (`briefingCardId`) REFERENCES `candidate_briefing_cards`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `briefing_notification_logs` ADD CONSTRAINT `briefing_notification_logs_candidateUserId_fkey` FOREIGN KEY (`candidateUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
