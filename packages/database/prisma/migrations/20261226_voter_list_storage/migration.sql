ALTER TABLE voters
  ADD COLUMN coverImage VARCHAR(255) NULL,
  ADD COLUMN colorCode VARCHAR(40) NULL,
  ADD COLUMN newAddress VARCHAR(500) NULL,
  ADD INDEX voters_organizationId_serialNumber_id_idx (organizationId, serialNumber, id);
