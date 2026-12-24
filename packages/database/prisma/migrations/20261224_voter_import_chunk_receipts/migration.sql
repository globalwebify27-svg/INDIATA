CREATE TABLE `voter_import_chunk_receipts` (
    `batchId` VARCHAR(36) NOT NULL,
    `firstSourceRow` INTEGER NOT NULL,
    `lastSourceRow` INTEGER NOT NULL,

    PRIMARY KEY (`batchId`, `firstSourceRow`, `lastSourceRow`),
    CONSTRAINT `voter_import_chunk_receipts_batchId_fkey`
        FOREIGN KEY (`batchId`) REFERENCES `voter_import_batches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
