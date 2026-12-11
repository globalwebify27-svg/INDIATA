-- =============================================================
-- Karyakarta Phase 1 Safe Non-Destructive Migration
-- 1. Migrate VoterClassification to 5-point spectrum safely
-- 2. Add Kutumb Pramukh override lock + Advanced Filter fields on voters
-- 3. Standardize IssueTicket categories without data loss
-- 4. Create Low Crowd Alert & Phone Book persistence tables
-- =============================================================

-- Step 1A: Expand ENUMs on voters.classification & local_influencers.supportLeaning
ALTER TABLE `voters`
  MODIFY COLUMN `classification` ENUM(
    'SUPPORTER',
    'OPPONENT',
    'DOUBTFUL',
    'NEUTRAL',
    'UNDECIDED',
    'STRONG_SUPPORTER',
    'LEANING_SUPPORTER',
    'LEANING_OPPOSITION',
    'STRONG_OPPOSITION'
  ) NOT NULL DEFAULT 'NEUTRAL';

ALTER TABLE `local_influencers`
  MODIFY COLUMN `supportLeaning` ENUM(
    'SUPPORTER',
    'OPPONENT',
    'DOUBTFUL',
    'NEUTRAL',
    'UNDECIDED',
    'STRONG_SUPPORTER',
    'LEANING_SUPPORTER',
    'LEANING_OPPOSITION',
    'STRONG_OPPOSITION'
  ) NOT NULL DEFAULT 'NEUTRAL';

-- Step 1B: Preserve historical classifications by mapping old values to the 5-point spectrum
UPDATE `voters`
SET `classification` = CASE `classification`
  WHEN 'SUPPORTER' THEN 'STRONG_SUPPORTER'
  WHEN 'OPPONENT' THEN 'STRONG_OPPOSITION'
  WHEN 'DOUBTFUL' THEN 'NEUTRAL'
  WHEN 'UNDECIDED' THEN 'NEUTRAL'
  ELSE `classification`
END
WHERE `classification` IN ('SUPPORTER', 'OPPONENT', 'DOUBTFUL', 'UNDECIDED');

UPDATE `local_influencers`
SET `supportLeaning` = CASE `supportLeaning`
  WHEN 'SUPPORTER' THEN 'STRONG_SUPPORTER'
  WHEN 'OPPONENT' THEN 'STRONG_OPPOSITION'
  WHEN 'DOUBTFUL' THEN 'NEUTRAL'
  WHEN 'UNDECIDED' THEN 'NEUTRAL'
  ELSE `supportLeaning`
END
WHERE `supportLeaning` IN ('SUPPORTER', 'OPPONENT', 'DOUBTFUL', 'UNDECIDED');

-- Step 1C: Finalize 5-point spectrum ENUM definition
ALTER TABLE `voters`
  MODIFY COLUMN `classification` ENUM(
    'STRONG_SUPPORTER',
    'LEANING_SUPPORTER',
    'NEUTRAL',
    'LEANING_OPPOSITION',
    'STRONG_OPPOSITION'
  ) NOT NULL DEFAULT 'NEUTRAL';

ALTER TABLE `local_influencers`
  MODIFY COLUMN `supportLeaning` ENUM(
    'STRONG_SUPPORTER',
    'LEANING_SUPPORTER',
    'NEUTRAL',
    'LEANING_OPPOSITION',
    'STRONG_OPPOSITION'
  ) NOT NULL DEFAULT 'NEUTRAL';

-- Step 2: Add Kutumb Pramukh & 7-Group Advanced Filter columns to voters
ALTER TABLE `voters`
  ADD COLUMN `bloodGroup` VARCHAR(10) NULL,
  ADD COLUMN `alternatePhone` VARCHAR(20) NULL,
  ADD COLUMN `employmentStatus` VARCHAR(80) NULL,
  ADD COLUMN `incomeTier` VARCHAR(40) NULL,
  ADD COLUMN `supportScore` INT NULL,
  ADD COLUMN `kutumbPramukhSource` ENUM('AUTO', 'MANUAL') NULL,
  ADD COLUMN `kutumbPramukhLocked` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `officeInteractionCount` INT NOT NULL DEFAULT 0,
  ADD COLUMN `lastOfficeVisitAt` DATETIME(3) NULL,
  ADD COLUMN `nextOfficeFollowUpAt` DATETIME(3) NULL,
  ADD COLUMN `historicalTurnoutJson` TEXT NULL,
  ADD COLUMN `rollVerificationStatus` VARCHAR(30) NULL DEFAULT 'FINAL_VERIFIED';

-- Preserve existing family heads as AUTO-tagged (unlocked) if not already tagged
UPDATE `voters`
SET `kutumbPramukhSource` = 'AUTO',
    `isImportant` = true
WHERE `familyHead` = true AND `kutumbPramukhSource` IS NULL;

CREATE INDEX `voters_organizationId_familyHead_kutumbPramukhLocked_idx` ON `voters`(`organizationId`, `familyHead`, `kutumbPramukhLocked`);
CREATE INDEX `voters_organizationId_boothNumber_houseNo_lastName_idx` ON `voters`(`organizationId`, `boothNumber`, `houseNo`, `lastName`);
CREATE INDEX `voters_organizationId_rollVerificationStatus_idx` ON `voters`(`organizationId`, `rollVerificationStatus`);
CREATE INDEX `voters_organizationId_employmentStatus_idx` ON `voters`(`organizationId`, `employmentStatus`);
CREATE INDEX `voters_organizationId_incomeTier_idx` ON `voters`(`organizationId`, `incomeTier`);

-- Step 3: Standardize existing IssueTicket categories while preserving historical rows
UPDATE `issue_tickets`
SET `category` = CASE
  WHEN `category` IN ('Water Supply', 'Municipal / Water Supply') THEN 'Water Supply & Drainage'
  WHEN `category` IN ('Road Infrastructure', 'Roads & Infrastructure', 'Infrastructure / Roads') THEN 'Roads & Streetlights'
  WHEN `category` IN ('Sanitation') THEN 'Garbage & Sanitation'
  WHEN `category` IN ('Pension / Scheme', 'Pension & Ration') THEN 'Ration Card & Govt. Schemes'
  ELSE `category`
END
WHERE `category` IN (
  'Water Supply',
  'Municipal / Water Supply',
  'Road Infrastructure',
  'Roads & Infrastructure',
  'Infrastructure / Roads',
  'Sanitation',
  'Pension / Scheme',
  'Pension & Ration'
);

-- Step 4: Create Low Crowd Alert Batches & Recipients tables
CREATE TABLE `low_crowd_alert_batches` (
  `id` VARCHAR(36) NOT NULL,
  `organizationId` VARCHAR(36) NOT NULL,
  `boothNumber` VARCHAR(50) NULL,
  `triggeredById` VARCHAR(36) NULL,
  `triggeredByName` VARCHAR(150) NOT NULL,
  `flowType` ENUM('ONE_ON_ONE', 'BULK_API') NOT NULL DEFAULT 'BULK_API',
  `provider` VARCHAR(60) NOT NULL,
  `templateText` TEXT NOT NULL,
  `totalSelected` INT NOT NULL DEFAULT 0,
  `eligibleCount` INT NOT NULL DEFAULT 0,
  `skippedMissingMobile` INT NOT NULL DEFAULT 0,
  `sentCount` INT NOT NULL DEFAULT 0,
  `failedCount` INT NOT NULL DEFAULT 0,
  `pendingCount` INT NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  INDEX `lcab_org_crt_idx`(`organizationId`, `createdAt`),
  INDEX `lcab_org_booth_idx`(`organizationId`, `boothNumber`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `low_crowd_alert_recipients` (
  `id` VARCHAR(36) NOT NULL,
  `batchId` VARCHAR(36) NOT NULL,
  `organizationId` VARCHAR(36) NOT NULL,
  `voterId` VARCHAR(36) NOT NULL,
  `voterName` VARCHAR(150) NOT NULL,
  `boothNumber` VARCHAR(50) NULL,
  `mobile` VARCHAR(20) NULL,
  `flowType` ENUM('ONE_ON_ONE', 'BULK_API') NOT NULL DEFAULT 'BULK_API',
  `status` ENUM('PENDING', 'SENT', 'DELIVERED', 'FAILED', 'SKIPPED_NO_MOBILE', 'REDIRECTED_WA_ME') NOT NULL DEFAULT 'PENDING',
  `providerMessageId` VARCHAR(120) NULL,
  `errorCode` VARCHAR(60) NULL,
  `errorMessage` VARCHAR(500) NULL,
  `sentAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  INDEX `lcar_org_voter_idx`(`organizationId`, `voterId`, `createdAt`),
  INDEX `lcar_batch_status_idx`(`batchId`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Step 5: Create Phone Book tables
CREATE TABLE `phone_book_contacts` (
  `id` VARCHAR(36) NOT NULL,
  `organizationId` VARCHAR(36) NOT NULL,
  `ownerUserId` VARCHAR(36) NOT NULL,
  `ownerRole` ENUM('SUPER_ADMIN', 'DISTRIBUTOR', 'CANDIDATE_ADMIN', 'KARYAKARTA') NOT NULL DEFAULT 'KARYAKARTA',
  `ownerName` VARCHAR(150) NOT NULL,
  `ownerBooths` VARCHAR(255) NULL,
  `name` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(25) NOT NULL,
  `normalizedPhone` VARCHAR(20) NOT NULL,
  `source` ENUM('MOBILE_SYNC', 'MANUAL_ADD') NOT NULL DEFAULT 'MOBILE_SYNC',
  `deviceContactId` VARCHAR(120) NULL,
  `linkedVoterId` VARCHAR(36) NULL,
  `linkedEpicId` VARCHAR(30) NULL,
  `boothNumber` VARCHAR(50) NULL,
  `matchStatus` VARCHAR(20) NOT NULL DEFAULT 'UNMAPPED',
  `syncedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  UNIQUE INDEX `pbc_org_owner_phone_key`(`organizationId`, `ownerUserId`, `normalizedPhone`),
  INDEX `pbc_org_owner_idx`(`organizationId`, `ownerUserId`),
  INDEX `pbc_org_norm_phone_idx`(`organizationId`, `normalizedPhone`),
  INDEX `pbc_org_booth_idx`(`organizationId`, `boothNumber`),
  INDEX `pbc_org_voter_idx`(`organizationId`, `linkedVoterId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `phone_book_sync_logs` (
  `id` VARCHAR(36) NOT NULL,
  `organizationId` VARCHAR(36) NOT NULL,
  `ownerUserId` VARCHAR(36) NOT NULL,
  `ownerName` VARCHAR(150) NOT NULL,
  `deviceType` VARCHAR(30) NOT NULL DEFAULT 'ANDROID',
  `totalReceived` INT NOT NULL DEFAULT 0,
  `insertedCount` INT NOT NULL DEFAULT 0,
  `updatedCount` INT NOT NULL DEFAULT 0,
  `matchedVoterCount` INT NOT NULL DEFAULT 0,
  `syncedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `pbsl_org_owner_sync_idx`(`organizationId`, `ownerUserId`, `syncedAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Foreign Keys
ALTER TABLE `low_crowd_alert_batches`
  ADD CONSTRAINT `lcab_orgId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `lcab_triggeredById_fkey` FOREIGN KEY (`triggeredById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `low_crowd_alert_recipients`
  ADD CONSTRAINT `lcar_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `low_crowd_alert_batches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `lcar_orgId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `lcar_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `phone_book_contacts`
  ADD CONSTRAINT `pbc_orgId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `pbc_ownerUserId_fkey` FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `pbc_linkedVoterId_fkey` FOREIGN KEY (`linkedVoterId`) REFERENCES `voters`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `phone_book_sync_logs`
  ADD CONSTRAINT `pbsl_orgId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `pbsl_ownerUserId_fkey` FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
