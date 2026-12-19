ALTER TABLE `new_voter_registrations`
  ADD COLUMN `photoUrl` VARCHAR(500) NULL,
  ADD COLUMN `ageProofUrl` VARCHAR(500) NULL,
  ADD COLUMN `addressProofUrl` VARCHAR(500) NULL,
  DROP COLUMN `photoDataUrl`,
  DROP COLUMN `ageProofDataUrl`,
  DROP COLUMN `addressProofDataUrl`;
