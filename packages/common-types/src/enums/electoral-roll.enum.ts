export enum ElectoralRollStatus {
  DRAFT = "DRAFT",
  ACTIVE = "ACTIVE",
  ARCHIVED = "ARCHIVED",
}

export enum VoterImportBatchStatus {
  PENDING = "PENDING",
  PROCESSING = "PROCESSING",
  COMPLETED = "COMPLETED",
  COMPLETED_WITH_WARNINGS = "COMPLETED_WITH_WARNINGS",
  FAILED = "FAILED",
}

export enum ImportErrorSeverity {
  WARNING = "WARNING",
  ERROR = "ERROR",
}

export enum ImportErrorResolution {
  OPEN = "OPEN",
  ACKNOWLEDGED = "ACKNOWLEDGED",
  RESOLVED = "RESOLVED",
  IGNORED = "IGNORED",
}
