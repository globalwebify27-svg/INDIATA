"use strict";

const assert = require("node:assert/strict");

const expectedCounts = {
  User: 9, Distributor: 2, Organization: 2, Constituency: 2, ElectoralRoll: 2,
  PollingBooth: 5, Voter: 242, VoterSurveyRecord: 5, VoterTurnoutAudit: 3,
  IssueTicket: 5, VoterCorrectionRequest: 3, PhoneBookContact: 6, PhoneBookSyncLog: 3,
  VoterSlipDispatch: 6, SubscriptionPlan: 4, PartnerStoreConfig: 1, PortalProfileSettings: 1,
  RegistrationEnquiry: 4, SubscriptionRequest: 3, DistributorTransaction: 108,
  DistributorPayout: 5, CampaignRecord: 5, CampaignQuotaRequest: 3, OrganizationChannelConfig: 2,
  PlatformNotificationJob: 2, NotificationDeliveryLog: 4, PlatformNotificationTemplate: 2,
  KaryakartaNotification: 3, KaryakartaNotificationReceipt: 3, AuditLog: 6,
};

function verifyManifest(models, datamodel) {
  assert.deepEqual(Object.fromEntries(Object.entries(models).map(([name, rows]) => [name, rows.length])), expectedCounts);
  const metadata = new Map(datamodel.models.map((model) => [model.name, model]));
  const enums = new Map(datamodel.enums.map((entry) => [entry.name, new Set(entry.values.map(({ name }) => name))]));
  for (const [name, records] of Object.entries(models)) {
    const model = metadata.get(name);
    assert(model, "Unknown model: " + name);
    const attributes = new Map(model.fields.filter((field) => field.kind !== "object").map((field) => [field.name, field]));
    const unique = [
      ...model.fields.filter((field) => field.isId || field.isUnique).map((field) => [field.name]),
      ...model.uniqueFields,
    ];
    for (const fields of unique) {
      const keys = records.map((row) => fields.map((field) => row[field])).filter((values) => values.every((v) => v != null));
      assert.equal(new Set(keys.map((key) => JSON.stringify(key))).size, keys.length, "Duplicate " + name + " key");
    }
    for (const row of records) {
      for (const [key, value] of Object.entries(row)) {
        const field = attributes.get(key);
        assert(field, "Unknown scalar: " + name + "." + key);
        if (value == null) {
          assert(!field.isRequired, "Null required scalar: " + name + "." + key);
        } else if (field.kind === "enum") {
          assert(enums.get(field.type).has(value), "Invalid enum: " + name + "." + key);
        } else if (field.type === "Int") {
          assert(Number.isInteger(value), "Non-integer: " + name + "." + key);
        } else if (field.type === "DateTime") {
          assert(value instanceof Date && !isNaN(value), "Invalid date: " + name + "." + key);
        } else if (field.type === "Boolean") {
          assert.equal(typeof value, "boolean", name + "." + key);
        } else if (field.type === "Decimal") {
          assert.match(value, /^\d+(\.\d+)?$/, name + "." + key);
        } else {
          assert.equal(typeof value, "string", name + "." + key);
        }
      }
      for (const field of attributes.values()) {
        if (field.isRequired && !field.hasDefaultValue && !field.isUpdatedAt) {
          assert(row[field.name] != null, "Missing scalar: " + name + "." + field.name);
        }
      }
      for (const rel of model.fields.filter((field) => field.relationFromFields?.length)) {
        if (!rel.relationFromFields.every((field) => row[field] != null)) continue;
        const parent = models[rel.type]?.find((target) =>
          rel.relationFromFields.every((field, index) => row[field] === target[rel.relationToFields[index]]));
        assert(parent, "Missing relation: " + name + "." + rel.name);
        if (row.organizationId && parent.organizationId) {
          assert.equal(row.organizationId, parent.organizationId, "Cross-tenant relation: " + name + "." + rel.name);
        }
      }
    }
  }

  const org = (code) => models.Organization.find((row) => row.slug === "phase03-" + code.toLowerCase());
  const user = (key) => models.User.find((row) => row.username === "phase03-" + key);
  const byOrganization = (records, organization) => records.filter((row) => row.organizationId === organization.id);
  const roll = (rows) => ({
    voters: rows.length, voted: rows.filter((row) => row.isVoted).length,
    visited: rows.filter((row) => row.isVisited).length, mobile: rows.filter((row) => row.phone).length,
  });
  const scopes = {};
  for (const key of ["ka1", "ka2", "ka0", "kb1"]) {
    const worker = user(key);
    const scope = JSON.parse(worker.assignedBooths);
    const scopedVoters = models.Voter.filter((voter) =>
      voter.organizationId === worker.organizationId && scope.booths.includes(voter.boothNumber) &&
      voter.serialNumber >= (scope.serialFrom ?? 0) && voter.serialNumber <= (scope.serialTo ?? Infinity));
    scopes[key] = roll(scopedVoters);
    const voterIds = new Set(scopedVoters.map((voter) => voter.id));
    for (const [name, ownerField] of [
      ["VoterSlipDispatch", "dispatchedById"], ["IssueTicket", "karyakartaId"],
      ["VoterSurveyRecord", "karyakartaId"], ["VoterTurnoutAudit", "actingUserId"],
      ["VoterCorrectionRequest", "karyakartaId"],
    ]) {
      assert(models[name].filter((entry) => entry[ownerField] === worker.id)
        .every((entry) => voterIds.has(entry.voterId)), "Record outside worker scope: " + name);
    }
    assert(models.PhoneBookContact.filter((entry) => entry.ownerUserId === worker.id)
      .every((entry) => !entry.linkedVoterId || voterIds.has(entry.linkedVoterId)), "Contact outside worker scope");
  }
  assert.deepEqual(scopes, {
    ka1: { voters: 205, voted: 60, visited: 150, mobile: 160 },
    ka2: { voters: 12, voted: 5, visited: 8, mobile: 9 },
    ka0: { voters: 0, voted: 0, visited: 0, mobile: 0 },
    kb1: { voters: 8, voted: 2, visited: 4, mobile: 6 },
  });
  const tenants = {};
  for (const [code, expected] of [
    ["A", { voters: 230, voted: 72, visited: 167, mobile: 179, booths: 3, blos: 2, households: 4 }],
    ["B", { voters: 12, voted: 2, visited: 6, mobile: 9, booths: 2, blos: 0, households: 1 }],
  ]) {
    const organization = org(code);
    const voters = byOrganization(models.Voter, organization);
    const booths = byOrganization(models.PollingBooth, organization);
    const families = new Map();
    for (const voter of voters.filter((voter) => voter.familyId)) {
      if (!families.has(voter.familyId)) families.set(voter.familyId, []);
      families.get(voter.familyId).push(voter);
    }
    for (const household of families.values()) {
      assert.equal(household.filter((member) => member.familyHead).length, 1);
      assert.equal(new Set(household.map((member) => member.boothId)).size, 1);
      assert(household.every((member) => member.familyMembersCount === household.length));
    }
    tenants[code] = { ...roll(voters), booths: booths.length, blos: booths.filter((b) => b.bloName).length, households: families.size };
    assert.deepEqual(tenants[code], expected);
    for (const name of ["DistributorTransaction", "SubscriptionRequest"]) {
      assert(byOrganization(models[name], organization).every((entry) => entry.distributorId === organization.distributorId));
    }
  }

  const ledger = {};
  for (const code of ["A", "B"]) {
    const id = org(code).distributorId;
    const rows = models.DistributorTransaction.filter((row) => row.distributorId === id);
    const paid = rows.filter((row) => row.status === "COMPLETED");
    const payouts = models.DistributorPayout.filter((row) => row.distributorId === id);
    const sum = (list, field) => list.reduce((total, row) => total + Math.round(Number(row[field]) * 100), 0) / 100;
    const gross = sum(paid, "grossAmount");
    const commission = sum(paid, "commissionAmount");
    const settled = sum(payouts.filter((row) => row.status === "SETTLED"), "amount");
    const reserved = sum(payouts.filter((row) => ["APPROVED", "PENDING"].includes(row.status)), "amount");
    const months = [9, 10, 11].map((month) => sum(paid.filter((row) => row.createdAt.getUTCMonth() === month), "grossAmount"));
    ledger[code] = { transactions: rows.length, gross, commission, settled, reserved, available: Math.max(0, commission - settled - reserved), months };
  }
  assert.deepEqual(ledger, {
    A: { transactions: 106, gross: 195000, commission: 39000, settled: 10000, reserved: 6000, available: 23000, months: [30000, 70000, 95000] },
    B: { transactions: 2, gross: 30000, commission: 4500, settled: 0, reserved: 1000, available: 3500, months: [0, 10000, 20000] },
  });

  const platform = {
    deliveredMessages: models.CampaignRecord.filter((row) => row.channel !== "AI_VOICE").reduce((sum, row) => sum + row.deliveredCount, 0),
    voiceAttempts: models.CampaignRecord.filter((row) => row.channel === "AI_VOICE").reduce((sum, row) => sum + row.recipientCount, 0),
    voiceMinutes: models.CampaignRecord.reduce((sum, row) => sum + row.answeredCount * (row.callDurationSeconds ?? 0) / 60, 0),
    cost: models.CampaignRecord.reduce((sum, row) => sum + Number(row.estimatedCostInr), 0),
    aiUsed: Math.max(org("A").aiCreditsUsed, models.User.filter((row) => row.organizationId === org("A").id && row.role === "KARYAKARTA").reduce((sum, row) => sum + row.aiTokensUsed, 0)),
  };
  assert.deepEqual(platform, { deliveredMessages: 159, voiceAttempts: 40, voiceMinutes: 18, cost: 121, aiUsed: 8200 });
  assert(models.PlatformNotificationJob.every((job) => ["DRAFT", "SENT"].includes(job.status) && !job.nextRunAt && !job.scheduledAt && !job.cronExpression));
  assert(models.CampaignRecord.every((campaign) => ["COMPLETED", "DRAFT"].includes(campaign.status)));
  return { tenants, scopes, ledger, platform };
}

module.exports = { verifyManifest };

