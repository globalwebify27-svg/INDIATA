ALTER TABLE voters
  ADD INDEX voters_organizationId_lastName_id_idx (organizationId, lastName, id),
  ADD INDEX voters_organizationId_age_id_idx (organizationId, age, id),
  ADD INDEX voters_organizationId_name_id_idx (organizationId, name, id),
  ADD INDEX voters_organizationId_boothNumber_id_idx (organizationId, boothNumber, id),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE polling_booths
  ADD INDEX polling_booths_organizationId_totalVoters_id_idx (organizationId, totalVoters, id),
  ADD INDEX polling_booths_organizationId_partNumber_id_idx (organizationId, partNumber, id),
  ALGORITHM=INPLACE, LOCK=NONE;

CREATE TABLE tenant_filter_options (
  organizationId VARCHAR(36) NOT NULL,
  id VARCHAR(64) NOT NULL,
  category VARCHAR(100) NOT NULL,
  name VARCHAR(200) NOT NULL,
  code VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  usageCount INT NOT NULL DEFAULT 0,
  isActive BOOLEAN NOT NULL DEFAULT TRUE,
  sortOrder INT NOT NULL,
  PRIMARY KEY (organizationId, id),
  INDEX tenant_filter_options_organizationId_sortOrder_idx (organizationId, sortOrder),
  CONSTRAINT tenant_filter_options_organizationId_fkey FOREIGN KEY (organizationId) REFERENCES organizations(id) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
