-- ==============================================================================
-- Phase 1: Voter & PollingBooth Index Optimization for 22-30 Lakh Scale
-- 1. Drop redundant / low-selectivity B-Tree indexes on `voters` & `polling_booths`
-- 2. Add high-selectivity composite indexes for polling-day & stance queries
-- 3. Add FULLTEXT index on (name, marathiName, address) for <50ms text search
-- Uses pure MySQL prepared statements so execution is idempotent across db-push/migrated DBs.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. polling_booths: drop redundant index covered by UNIQUE(organizationId, boothNumber)
-- ------------------------------------------------------------------------------
SET @idx_exists := (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'polling_booths' AND index_name = 'polling_booths_organizationId_boothNumber_idx'
);
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `polling_booths_organizationId_boothNumber_idx` ON `polling_booths`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

-- ------------------------------------------------------------------------------
-- 2. voters: drop 12 redundant / low-selectivity composite indexes
-- ------------------------------------------------------------------------------
SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_boothNumber_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_boothNumber_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_classification_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_classification_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_familyHead_kutumbPramukhLocked_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_familyHead_kutumbPramukhLocked_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_isVoted_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_isVoted_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_isVisited_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_isVisited_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_boothNumber_houseNo_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_boothNumber_houseNo_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_lastName_boothNumber_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_lastName_boothNumber_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_ward_classification_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_ward_classification_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_age_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_age_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_rollVerificationStatus_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_rollVerificationStatus_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_employmentStatus_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_employmentStatus_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_incomeTier_idx');
SET @sql_stmt := IF(@idx_exists > 0, 'DROP INDEX `voters_organizationId_incomeTier_idx` ON `voters`', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

-- ------------------------------------------------------------------------------
-- 3. voters: create high-selectivity composite indexes + FULLTEXT search index
-- ------------------------------------------------------------------------------
SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_classification_isVoted_idx');
SET @sql_stmt := IF(@idx_exists = 0, 'CREATE INDEX `voters_organizationId_classification_isVoted_idx` ON `voters`(`organizationId`, `classification`, `isVoted`)', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_organizationId_boothNumber_isVoted_idx');
SET @sql_stmt := IF(@idx_exists = 0, 'CREATE INDEX `voters_organizationId_boothNumber_isVoted_idx` ON `voters`(`organizationId`, `boothNumber`, `isVoted`)', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;

SET @idx_exists := (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'voters' AND index_name = 'voters_name_marathiName_address_idx');
SET @sql_stmt := IF(@idx_exists = 0, 'CREATE FULLTEXT INDEX `voters_name_marathiName_address_idx` ON `voters`(`name`, `marathiName`, `address`)', 'SELECT 1');
PREPARE s FROM @sql_stmt; EXECUTE s; DEALLOCATE PREPARE s;
