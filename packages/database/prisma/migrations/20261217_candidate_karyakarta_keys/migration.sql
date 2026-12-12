-- =============================================================
-- Candidate-Level Karyakarta Unique Key & Reactivation Key Migration
-- 1. Add candidate-scoped karyakartaUniqueKey & karyakartaReactivationKey to organizations
-- 2. Remove global @unique constraint on users.activationKey so all karyakartas
--    of the same candidate share the candidate's unique key
-- 3. Safely backfill existing organizations and synchronize karyakarta keys
-- =============================================================

-- Step 1: Add candidate-level key columns to organizations
ALTER TABLE `organizations`
  ADD COLUMN `karyakartaUniqueKey` VARCHAR(12) NULL,
  ADD COLUMN `karyakartaReactivationKey` VARCHAR(12) NULL;

CREATE UNIQUE INDEX `organizations_karyakartaUniqueKey_key` ON `organizations`(`karyakartaUniqueKey`);
CREATE UNIQUE INDEX `organizations_karyakartaReactivationKey_key` ON `organizations`(`karyakartaReactivationKey`);

-- Step 2: Drop old global unique index on users.activationKey and widen column
DROP INDEX `users_activationKey_key` ON `users`;

ALTER TABLE `users`
  MODIFY COLUMN `activationKey` VARCHAR(12) NULL;

CREATE INDEX `users_organizationId_activationKey_idx` ON `users`(`organizationId`, `activationKey`);
CREATE INDEX `users_organizationId_reactivationKey_idx` ON `users`(`organizationId`, `reactivationKey`);

-- Step 3: Non-destructive backfill for existing organizations
UPDATE `organizations` o
SET
  o.`karyakartaUniqueKey` = COALESCE(
    (
      SELECT u.`activationKey`
      FROM `users` u
      WHERE u.`organizationId` = o.`id`
        AND u.`role` = 'KARYAKARTA'
        AND u.`activationKey` IS NOT NULL
      ORDER BY u.`createdAt` ASC
      LIMIT 1
    ),
    UPPER(SUBSTRING(REPLACE(o.`id`, '-', ''), 1, 6))
  ),
  o.`karyakartaReactivationKey` = LPAD(MOD(CONV(SUBSTRING(MD5(CONCAT(o.`id`, '-react')), 1, 8), 16, 10), 900000) + 100000, 6, '0')
WHERE o.`karyakartaUniqueKey` IS NULL;

-- Step 4: Align all existing karyakartas to their candidate organization's unique & reactivation keys
UPDATE `users` u
INNER JOIN `organizations` o ON u.`organizationId` = o.`id`
SET
  u.`activationKey` = o.`karyakartaUniqueKey`,
  u.`reactivationKey` = o.`karyakartaReactivationKey`
WHERE u.`role` = 'KARYAKARTA';
