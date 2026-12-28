ALTER TABLE `phone_book_contacts`
  ADD COLUMN `familyName` VARCHAR(150) NULL,
  ADD COLUMN `notes` TEXT NULL;

ALTER TABLE `voters`
  ADD COLUMN `tagsJson` JSON NULL,
  ADD COLUMN `quickFlagsJson` JSON NULL,
  ADD COLUMN `officeVisits` JSON NULL;

CREATE TABLE `voter_notes` (
  `id` VARCHAR(36) NOT NULL,
  `voterId` VARCHAR(36) NOT NULL,
  `organizationId` VARCHAR(36) NOT NULL,
  `authorId` VARCHAR(36) NOT NULL,
  `authorName` VARCHAR(150) NOT NULL,
  `text` TEXT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `voter_notes_organizationId_voterId_createdAt_idx` (`organizationId`, `voterId`, `createdAt`),
  INDEX `voter_notes_voterId_idx` (`voterId`),
  CONSTRAINT `voter_notes_voterId_fkey` FOREIGN KEY (`voterId`) REFERENCES `voters` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
