-- Safe, zero-data-loss additive migration for Pages 9-10 Distributor Login & Self-Registration.
-- Preserves offline_sync_batches, voice_intake_records, and all existing data untouched.

ALTER TABLE `distributors`
  ADD COLUMN `applicationId` VARCHAR(32) NULL,
  ADD COLUMN `onboardingType` VARCHAR(32) NOT NULL DEFAULT 'ADMIN_CREATED',
  ADD COLUMN `isVisibleInDirectory` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `canAccessPortal` BOOLEAN NOT NULL DEFAULT true,
  MODIFY COLUMN `companyName` VARCHAR(150) NULL,
  MODIFY COLUMN `status` ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED', 'PENDING', 'PENDING_VERIFICATION', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'APPROVED_ACTIVE', 'REJECTED') NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN `cancelledChequeUrl` VARCHAR(500) NULL,
  ADD COLUMN `state` VARCHAR(80) NULL,
  ADD COLUMN `district` VARCHAR(100) NULL,
  ADD COLUMN `cityTaluka` VARCHAR(120) NULL,
  ADD COLUMN `pinCode` VARCHAR(10) NULL,
  ADD COLUMN `fullAddress` VARCHAR(500) NULL,
  ADD COLUMN `latitude` DECIMAL(10, 7) NULL,
  ADD COLUMN `longitude` DECIMAL(10, 7) NULL,
  ADD COLUMN `locationCapturedAt` DATETIME(3) NULL,
  ADD COLUMN `mobileVerifiedAt` DATETIME(3) NULL,
  ADD COLUMN `emailVerifiedAt` DATETIME(3) NULL,
  ADD COLUMN `declarationAcceptedAt` DATETIME(3) NULL,
  ADD COLUMN `aadhaarHash` VARCHAR(128) NULL,
  ADD COLUMN `aadhaarEncrypted` VARCHAR(255) NULL,
  ADD COLUMN `aadhaarMasked` VARCHAR(20) NULL,
  ADD COLUMN `aadhaarFrontUrl` VARCHAR(500) NULL,
  ADD COLUMN `aadhaarBackUrl` VARCHAR(500) NULL,
  ADD COLUMN `panNumber` VARCHAR(16) NULL,
  ADD COLUMN `panCardUrl` VARCHAR(500) NULL,
  ADD COLUMN `flaggedFieldsJson` TEXT NULL,
  ADD COLUMN `adminRemarks` TEXT NULL,
  ADD COLUMN `rejectionReason` TEXT NULL,
  ADD COLUMN `suspendedReason` TEXT NULL,
  ADD COLUMN `reviewedById` VARCHAR(36) NULL,
  ADD COLUMN `reviewedAt` DATETIME(3) NULL,
  ADD UNIQUE INDEX `distributors_applicationId_key`(`applicationId`),
  ADD INDEX `distributors_isVisibleInDirectory_idx`(`isVisibleInDirectory`),
  ADD INDEX `distributors_onboardingType_idx`(`onboardingType`);

ALTER TABLE `users`
  ADD COLUMN `username` VARCHAR(64) NULL,
  ADD UNIQUE INDEX `users_username_key`(`username`);

CREATE TABLE IF NOT EXISTS `distributor_otp_challenges` (
  `id` VARCHAR(36) NOT NULL,
  `channel` VARCHAR(16) NOT NULL,
  `target` VARCHAR(120) NOT NULL,
  `otpHash` VARCHAR(128) NOT NULL,
  `verifiedTokenHash` VARCHAR(128) NULL,
  `verifiedAt` DATETIME(3) NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `distributor_otp_challenges_channel_target_idx`(`channel`, `target`),
  INDEX `distributor_otp_challenges_expiresAt_idx`(`expiresAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
