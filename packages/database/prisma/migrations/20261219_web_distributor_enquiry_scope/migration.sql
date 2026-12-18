ALTER TABLE `registration_enquiries` ADD COLUMN `distributorId` VARCHAR(36) NULL;

CREATE INDEX `registration_enquiries_distributorId_createdAt_idx`
  ON `registration_enquiries` (`distributorId`, `createdAt`);

ALTER TABLE `registration_enquiries` ADD CONSTRAINT `registration_enquiries_distributorId_fkey`
  FOREIGN KEY (`distributorId`) REFERENCES `distributors` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
