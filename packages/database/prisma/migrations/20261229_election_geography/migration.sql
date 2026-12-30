CREATE TABLE `election_type_configs` (
    `id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `nameLocal` VARCHAR(150) NULL,
    `levelSchemaJson` JSON NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `election_type_configs_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `geo_location_nodes` (
    `id` VARCHAR(36) NOT NULL,
    `parentId` VARCHAR(36) NULL,
    `levelType` VARCHAR(40) NOT NULL,
    `code` VARCHAR(64) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `nameLocal` VARCHAR(150) NULL,
    `defaultLanguage` VARCHAR(16) NULL,
    `electionTypeCodesJson` JSON NOT NULL,
    `latitude` DOUBLE NULL,
    `longitude` DOUBLE NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `geo_location_nodes_parentId_levelType_isActive_idx`(`parentId`, `levelType`, `isActive`),
    UNIQUE INDEX `geo_location_nodes_levelType_code_key`(`levelType`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `organizations` ADD COLUMN `geoNodeId` VARCHAR(36) NULL;

ALTER TABLE `registration_enquiries` ADD COLUMN `geoNodeId` VARCHAR(36) NULL;

ALTER TABLE `constituencies` ADD COLUMN `geoNodeId` VARCHAR(36) NULL;

ALTER TABLE `organizations` ADD CONSTRAINT `organizations_geoNodeId_fkey` FOREIGN KEY (`geoNodeId`) REFERENCES `geo_location_nodes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `registration_enquiries` ADD CONSTRAINT `registration_enquiries_geoNodeId_fkey` FOREIGN KEY (`geoNodeId`) REFERENCES `geo_location_nodes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `constituencies` ADD CONSTRAINT `constituencies_geoNodeId_fkey` FOREIGN KEY (`geoNodeId`) REFERENCES `geo_location_nodes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `geo_location_nodes` ADD CONSTRAINT `geo_location_nodes_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `geo_location_nodes`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
