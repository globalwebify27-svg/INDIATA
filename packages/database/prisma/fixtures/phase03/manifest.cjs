"use strict";

const { createHash } = require("node:crypto");

const version = "phase03-demo-v1";
const createdAt = new Date("2026-12-12T12:00:00.000Z");
const date = (day) => new Date("2026-12-" + String(day).padStart(2, "0") + "T12:00:00.000Z");
const uuid = (label) => {
  const value = createHash("sha256").update(version + ":" + label).digest("hex");
  return [
    value.slice(0, 8), value.slice(8, 12), "8" + value.slice(13, 16),
    "8" + value.slice(17, 20), value.slice(20, 32),
  ].join("-");
};
const phone = (number) => "00000" + String(number).padStart(5, "0");

const rolePortal = {
  SUPER_ADMIN: "SUPER_ADMIN",
  DISTRIBUTOR: "DISTRIBUTOR_PARTNER",
  CANDIDATE_ADMIN: "CANDIDATE_WAR_ROOM",
  KARYAKARTA: "KARYAKARTA_FIELD",
};

function buildFixture({ passwordHash = "<offline>", workforceKeys = {} } = {}) {
  const models = {};
  const refs = {};
  const add = (model, values) => (models[model] ??= []).push(values);
  const row = (model, key, values) => add(model, { id: uuid(model + ":" + key), ...values });
  const users = [
    ["super", "SUPER_ADMIN"], ["da", "DISTRIBUTOR"], ["db", "DISTRIBUTOR"],
    ["ca", "CANDIDATE_ADMIN", "A"], ["cb", "CANDIDATE_ADMIN", "B"],
    ["ka1", "KARYAKARTA", "A", ["101"], 205], ["ka2", "KARYAKARTA", "A", ["102"]],
    ["ka0", "KARYAKARTA", "A", []], ["kb1", "KARYAKARTA", "B", ["101"]],
  ];
  const userNames = Object.fromEntries(users.map(([key]) => [key, "Phase 03 " + key.toUpperCase()]));
  const userId = (key) => uuid("User:" + key);
  const orgId = (code) => uuid("Organization:" + code);
  const distId = (code) => uuid("Distributor:" + code);
  const geography = (code) => ({
    state: "Maharashtra", district: "Phase 03 District " + code,
    constituencyName: "Phase 03 Constituency " + code, electionType: "VIDHAN_SABHA",
  });
  const plan = (code) => code === "A" ? "ELECTION_MODULE" : "OFFICE_6M";
  const headers = {
    A: [[101, 210, 60, 150, 160, "ka1"], [102, 12, 5, 8, 9, "ka2"], [103, 8, 2, 4, 5]],
    B: [[101, 8, 2, 4, 6, "kb1"], [102, 4, 0, 2, 3]],
  };

  users.forEach(([key, role, code, booths, serialTo], index) => {
    row("User", key, {
      username: "phase03-" + key, email: key + "@phase03.invalid", phone: phone(1000 + index),
      name: userNames[key], role, status: "ACTIVE", passwordHash,
      organizationId: code ? orgId(code) : null,
      assignedBooths: booths ? JSON.stringify({ booths, ...(serialTo ? { serialFrom: 1, serialTo } : {}) }) : null,
      hasAiSeat: key === "ka1", aiTokensUsed: key === "ka1" ? 8200 : 0, createdAt,
    });
  });

  for (const code of ["A", "B"]) {
    const isA = code === "A";
    const distributor = isA ? "da" : "db";
    const organizationId = orgId(code);
    const district = geography(code);
    const constituencyId = uuid("Constituency:" + code);
    row("Distributor", code, {
      applicationId: "P03-DIST-" + code, onboardingType: "ADMIN_CREATED",
      companyName: "Phase 03 Distributor " + code, contactName: userNames[distributor],
      email: distributor + "@phase03.invalid", phone: phone(isA ? 1001 : 1002),
      userId: userId(distributor), status: "ACTIVE", canAccessPortal: true,
      isVisibleInDirectory: true, commissionRatePct: isA ? "20.00" : "15.00",
      bankAccountName: isA ? "Phase 03 Demo" : null, bankAccountNumber: isA ? "000000000000" : null,
      bankIfsc: isA ? "DEMO0000000" : null, bankName: isA ? "Phase 03 Test Bank" : null, createdAt,
    });
    row("Organization", code, {
      ...district, name: "Phase 03 Tenant " + code, slug: "phase03-" + code.toLowerCase(),
      status: "ACTIVE", distributorId: distId(code), planType: plan(code), hasAiMode: isA,
      aiSeatsLimit: isA ? 2 : 0, aiCreditsPool: isA ? 10000 : 0, aiCreditsUsed: isA ? 7800 : 0,
      karyakartaUniqueKey: workforceKeys[code]?.activation ?? null,
      karyakartaReactivationKey: workforceKeys[code]?.reactivation ?? null, createdAt,
    });
    row("Constituency", code, {
      organizationId, acNo: 101, name: district.constituencyName, district: district.district,
      state: district.state, electionType: district.electionType, createdAt,
    });
    row("ElectoralRoll", code, {
      organizationId, constituencyId, rollName: "Phase 03 Electoral Roll " + code,
      editionCode: "P03-" + code, revisionYear: 2026, isCurrent: true, status: "ACTIVE", createdAt,
    });
    row("OrganizationChannelConfig", code, {
      organizationId, whatsappCredits: isA ? 900 : 100, smsCredits: isA ? 500 : 50,
      voiceMinutes: isA ? 90 : 0, totalBalanceInr: 0,
      voiceEnabled: isA, whatsappEnabled: true, smsEnabled: true, createdAt,
    });
    for (const [booth, total, votes, visited, mobiles, worker] of headers[code]) {
      const boothNumber = String(booth);
      const boothLabel = code + "-" + boothNumber;
      const boothId = uuid("PollingBooth:" + boothLabel);
      const boothName = "Phase 03 Booth " + boothLabel;
      const hasBlo = isA && booth < 103;
      row("PollingBooth", boothLabel, {
        organizationId, constituencyId, boothNumber, boothName, partNumber: boothNumber, acNo: 101,
        totalVoters: total, maleVoters: Math.ceil(total / 2), femaleVoters: Math.floor(total / 2),
        bloName: hasBlo ? "Phase 03 BLO " + boothLabel : null,
        bloPhone: hasBlo ? phone(2000 + booth) : null,
        karyakartasCount: worker ? 1 : 0, createdAt,
      });
      for (let serialNumber = 1; serialNumber <= total; serialNumber += 1) {
        const outOfRange = worker === "ka1" && serialNumber > 205;
        const families = isA ? (booth === 101 ? [[1, 2, 3], [4, 5], [6, 7]] : booth === 102 ? [[1, 2]] : []) : booth === 101 ? [[1, 2]] : [];
        const family = families.find((members) => members.includes(serialNumber));
        const ref = boothLabel + "-" + serialNumber;
        const voterId = uuid("Voter:" + ref);
        refs[ref] = voterId;
        const isVoted = serialNumber <= votes || outOfRange;
        const isVisited = serialNumber <= visited || outOfRange;
        row("Voter", ref, {
          organizationId, constituencyId, boothId, boothNumber, boothName, electoralPart: boothNumber,
          epicId: "P03-" + ref, serialNumber, name: "Phase 03 Voter " + ref,
          gender: serialNumber % 2 ? "M" : "F", age: 25 + serialNumber % 45,
          phone: serialNumber <= mobiles || outOfRange ? phone(3000 + Object.keys(refs).length) : null,
          familyId: family ? uuid("family:" + boothLabel + "-" + family[0]) : null,
          familyHead: family?.[0] === serialNumber, familyMembersCount: family?.length ?? 1,
          isVoted, votedAt: isVoted ? "12:00 PM" : null,
          votedBy: isVoted ? (worker && !outOfRange ? userNames[worker] : userNames[isA ? "ca" : "cb"]) : null,
          isVisited, assignedKaryakartaId: worker && !outOfRange ? userId(worker) : null,
          lastVisitDate: isVisited ? "12 Dec 2026" : null,
          address: "Synthetic Address " + ref, createdAt,
        });
      }
    }
  }

  const voterAt = (code, booth, serial) => models.Voter.find((voter) => voter.id === refs[[code, booth, serial].join("-")]);
  const ownerData = (key) => ({
    ownerUserId: userId(key), ownerName: userNames[key],
    organizationId: orgId(key === "kb1" ? "B" : "A"),
  });
  for (const [code, booth, worker, count] of [["A", 101, "ka1", 3], ["A", 102, "ka2", 1], ["B", 101, "kb1", 1]]) {
    for (let i = 1; i <= count; i += 1) {
      row("VoterSurveyRecord", worker + "-" + i, {
        organizationId: orgId(code), voterId: voterAt(code, booth, i).id, karyakartaId: userId(worker),
        feedbackNotes: "Synthetic survey note", createdAt,
      });
    }
  }
  for (const [code, booth, worker, count] of [["A", 101, "ka1", 2], ["B", 101, "kb1", 1]]) {
    for (let i = 1; i <= count; i += 1) {
      row("VoterTurnoutAudit", worker + "-" + i, {
        organizationId: orgId(code), voterId: voterAt(code, booth, i).id,
        boothNumber: String(booth), status: "VOTED", actingUserId: userId(worker),
        actingUserName: userNames[worker], timestamp: createdAt.toISOString(), createdAt,
      });
    }
  }
  [
    ["A", 101, "ka1", 1, "NEW"], ["A", 101, "ka1", 2, "IN_PROGRESS"],
    ["A", 101, "ka1", 3, "RESOLVED"], ["A", 102, "ka2", 1, "NEW"], ["B", 101, "kb1", 1, "NEW"],
  ].forEach(([code, booth, worker, serial, status], index) => {
    const voter = voterAt(code, booth, serial);
    row("IssueTicket", String(index), {
      organizationId: orgId(code), karyakartaId: userId(worker), karyakartaName: userNames[worker],
      voterId: voter.id, voterName: voter.name, voterBooth: voter.boothNumber,
      ticketNumber: "P03-T-" + (index + 1), category: "GENERAL", title: "Phase 03 Issue " + (index + 1),
      description: "Synthetic fixture issue", status, createdAt,
    });
  });
  ["PENDING_WAR_ROOM", "APPROVED", "REJECTED"].forEach((status, index) => {
    const voter = voterAt("A", 101, index + 1);
    row("VoterCorrectionRequest", status, {
      organizationId: orgId("A"), voterId: voter.id, karyakartaId: userId("ka1"),
      proposedDataJson: JSON.stringify({ address: status === "APPROVED" ? voter.address : "Synthetic proposed address" }),
      reason: "Phase 03 review fixture", status, createdAt,
      reviewedById: index ? userId("ca") : null, reviewedAt: index ? date(13) : null,
    });
  });

  [
    ["ka1", 101, 1, "MOBILE_SYNC"], ["ka1", 101, 2, "MANUAL_ADD"], ["ka1", 101, 0, "MOBILE_SYNC"],
    ["ka2", 102, 0, "MANUAL_ADD"], ["ca", 103, 1, "MANUAL_ADD"], ["kb1", 101, 1, "MOBILE_SYNC"],
  ].forEach(([key, booth, serial, source], index) => {
    const voter = serial ? voterAt(key === "kb1" ? "B" : "A", booth, serial) : null;
    const number = voter?.phone ?? phone(4000 + index);
    row("PhoneBookContact", String(index), {
      ...ownerData(key), name: voter?.name ?? "Phase 03 Unlinked Contact",
      phone: number, normalizedPhone: number, boothNumber: String(booth),
      linkedVoterId: voter?.id ?? null, linkedEpicId: voter?.epicId ?? null,
      source, syncedAt: date(14), matchStatus: voter ? "MATCHED" : "UNMAPPED",
    });
  });
  [["ka1", 13], ["ka1", 14], ["kb1", 14]].forEach(([key, day], index) => {
    row("PhoneBookSyncLog", String(index), {
      ...ownerData(key), totalReceived: 1, insertedCount: 1,
      matchedVoterCount: index === 1 ? 0 : 1, syncedAt: date(day),
    });
  });
  [
    ["A", 101, "ka1", 1, "WHATSAPP_DIGITAL", "DELIVERED"],
    ["A", 101, "ka1", 2, "WHATSAPP_DIGITAL", "GENERATED"],
    ["A", 101, "ka1", 3, "WHATSAPP_DIGITAL", "FAILED"],
    ["A", 101, "ka1", 4, "THERMAL_58MM", "PRINTED"],
    ["A", 102, "ka2", 1, "SMS_DIGITAL", "DELIVERED"],
    ["B", 101, "kb1", 1, "THERMAL_58MM", "PRINTED"],
  ].forEach(([code, booth, key, serial, channel, status], index) => {
    row("VoterSlipDispatch", String(index), {
      organizationId: orgId(code), voterId: voterAt(code, booth, serial).id, boothNumber: String(booth),
      dispatchedById: userId(key), channel, status, dispatchedAt: date(14 + index),
    });
  });


  [
    ["election", "ELECTION", "ELECTION_MODULE", "65.00", 90, true, true],
    ["office", "OFFICE", "OFFICE_6M", "49.00", 180, false, true],
    ["trial", "TRIAL", "TRIAL_5D", "0.00", 5, false, true],
    ["archived", "ELECTION", "ELECTION_MODULE", "65.00", 90, false, false],
  ].forEach(([key, category, planType, priceInr, durationDays, aiIncluded, isActive], index) => {
    row("SubscriptionPlan", key, {
      code: "P03-" + key.toUpperCase(), name: "Phase 03 " + key, category, planType, durationDays,
      priceInr, aiIncluded, isActive, sortOrder: 10 * (index + 1),
      featuresJson: JSON.stringify(["Isolated fixture classification"]), createdAt,
    });
  });
  add("PartnerStoreConfig", {
    id: "default", storeBaseUrl: "https://store.phase03.invalid",
    evmDemoUrl: "https://store.phase03.invalid/evm",
    voterKioskUrl: "https://store.phase03.invalid/kiosk",
    merchandiseUrl: "https://store.phase03.invalid/items", printerOrderPhone: phone(9999),
  });
  row("PortalProfileSettings", "A", {
    organizationId: orgId("A"), configVersion: 2, settingsJson: JSON.stringify({
      candidateNameEn: userNames.ca, partyNameEn: "Phase 03 Party A",
      constituencyGeography: geography("A").constituencyName,
    }), createdAt,
  });

  ["PENDING", "REVIEWED", "APPROVED", "REJECTED"].forEach((status, index) => {
    const code = index < 3 ? "A" : "B";
    row("RegistrationEnquiry", String(index), {
      ...geography(code), enquiryNumber: "P03-ENQ-" + (index + 1),
      fullName: "Phase 03 Contact " + (index + 1), mobile: phone(5100 + index),
      email: "enquiry-" + index + "@phase03.invalid", passwordHash,
      candidateName: userNames[code === "A" ? "ca" : "cb"], candidateContact: phone(5200 + index),
      partyName: "Phase 03 Party " + code, candidateType: "INDIVIDUAL",
      requestedServices: "Phase 03 synthetic service request", status, distributorId: distId(code),
      createdOrganizationId: status === "APPROVED" ? orgId(code) : null, createdAt: date(10 + index),
    });
  });
  [["A", "ACTIVE", 11], ["A", "PENDING", 18], ["B", "DECLINED", 17]].forEach(([code, status, day], index) => {
    const { state, electionType, constituencyName } = geography(code);
    const isA = code === "A";
    row("SubscriptionRequest", String(index), {
      referenceId: "P03-REQ-" + (index + 1), organizationId: orgId(code),
      candidateName: userNames[isA ? "ca" : "cb"], partyName: "Phase 03 Party " + code,
      state, electionType, constituency: constituencyName, module: isA ? "ELECTION" : "OFFICE",
      planName: isA ? "Phase 03 election" : "Phase 03 office", planType: plan(code),
      durationLabel: isA ? "90 days" : "180 days", hasAiMode: isA,
      distributorId: distId(code), distributorName: "Phase 03 Distributor " + code,
      referralCode: "P03-" + code, status, createdAt: date(day),
      reviewedAt: status === "PENDING" ? null : date(day + 1),
      reviewedBy: status === "PENDING" ? null : userNames.super,
    });
  });
  const recordTransaction = (code, ref, cents, status, timestamp) => {
    const rate = code === "A" ? 20 : 15;
    row("DistributorTransaction", ref, {
      organizationId: orgId(code), distributorId: distId(code), planType: plan(code),
      transactionRef: "P03-TXN-" + ref, status, grossAmount: (cents / 100).toFixed(2),
      commissionRatePct: rate.toFixed(2), commissionAmount: (cents * rate / 10000).toFixed(2),
      paymentMethod: null, utrNumber: null, createdAt: timestamp,
    });
  };
  [[9, 30, 100000], [10, 35, 200000], [11, 38, 250000]].forEach(([month, count, cents]) => {
    for (let i = 1; i <= count; i += 1) {
      recordTransaction("A", "A-" + month + "-" + i, cents, "COMPLETED", new Date(Date.UTC(2026, month, 9, 12, i)));
    }
  });
  ["PENDING", "FAILED", "REFUNDED"].forEach((status, index) =>
    recordTransaction("A", "A-" + status, 300000, status, date(13 + index)),
  );
  recordTransaction("B", "B-NOV", 1000000, "COMPLETED", new Date(Date.UTC(2026, 10, 10)));
  recordTransaction("B", "B-DEC", 2000000, "COMPLETED", date(10));
  [
    ["A", "SETTLED", "10000.00"], ["A", "PENDING", "4000.00"], ["A", "APPROVED", "2000.00"],
    ["A", "REJECTED", "1000.00"], ["B", "PENDING", "1000.00"],
  ].forEach(([code, status, amount], index) => row("DistributorPayout", String(index), {
    distributorId: distId(code), payoutNumber: "P03-PAY-" + (index + 1), status, amount,
    requestedAt: date(14 + index), settledAt: status === "SETTLED" ? date(16) : null,
  }));
  [
    ["A", "WHATSAPP", "COMPLETED", 100, 90, 60, 0, 10, null, "65.00"],
    ["A", "SMS", "COMPLETED", 60, 54, 0, 0, 6, null, "9.00"],
    ["A", "AI_VOICE", "COMPLETED", 40, 24, 0, 24, 6, 45, "34.00"],
    ["B", "WHATSAPP", "COMPLETED", 20, 15, 0, 0, 5, null, "13.00"],
    ["B", "SMS", "DRAFT", 0, 0, 0, 0, 0, null, "0.00"],
  ].forEach(([code, channel, status, recipientCount, deliveredCount, readCount, answeredCount, failedCount, callDurationSeconds, estimatedCostInr], index) =>
    row("CampaignRecord", String(index), {
      organizationId: orgId(code), name: "Phase 03 Campaign " + (index + 1),
      channel, status, recipientCount, deliveredCount, readCount, answeredCount, failedCount,
      callDurationSeconds, estimatedCostInr, campaignType: "General Announcement",
      scheduledTime: "", createdDate: "2026-12-12", targetAudience: "Synthetic recipients",
      messageTemplate: "History fixture only", createdById: userId(code === "A" ? "ca" : "cb"), createdAt,
    }),
  );
  [["A", "PENDING_SUPER_ADMIN"], ["A", "APPROVED_CREDITED"], ["B", "REJECTED"]].forEach(([code, status], index) =>
    row("CampaignQuotaRequest", String(index), {
      organizationId: orgId(code), candidateName: userNames[code === "A" ? "ca" : "cb"],
      constituencyName: geography(code).constituencyName, requestType: "WHATSAPP",
      planName: "Phase 03 WhatsApp quota", whatsappCredits: 100, estimatedAmountInr: "65.00", status,
      submittedAt: createdAt, decisionAt: index ? date(13) : null, approvedBy: index ? userNames.super : null,
      rejectionReason: status === "REJECTED" ? "Synthetic rejection" : null,
    }),
  );

  for (const [key, status] of [["historical", "SENT"], ["draft", "DRAFT"]]) {
    row("PlatformNotificationJob", key, {
      title: "Phase 03 " + key, body: "Synthetic notification history", notificationType: "SYSTEM",
      targetScope: "CANDIDATES", targetIdsJson: JSON.stringify({ specificUserIds: [userId("ca"), userId("cb")] }),
      channelsJson: JSON.stringify(["IN_APP_PUSH", "EMAIL"]), scheduleType: "ONCE",
      status, scheduledAt: null, nextRunAt: null, cronExpression: null,
      lastRunAt: status === "SENT" ? createdAt : null, createdById: userId("super"), createdAt,
    });
  }
  [["IN_APP_PUSH", "SENT", "ca"], ["EMAIL", "SENT", "cb"], ["EMAIL", "FAILED", "ca"], ["EMAIL", "SKIPPED_CAP", "kb1"]].forEach(([channel, status, key], index) =>
    row("NotificationDeliveryLog", String(index), {
      jobId: uuid("PlatformNotificationJob:historical"), channel, recipientUserId: userId(key),
      recipientTarget: key + "@phase03.invalid", recipientName: userNames[key],
      recipientRole: key === "kb1" ? "KARYAKARTA" : "CANDIDATE_ADMIN",
      notificationType: "SYSTEM", status, sentAt: createdAt,
    }),
  );
  ["IN_APP_PUSH", "EMAIL"].forEach((channel, index) => row("PlatformNotificationTemplate", channel, {
    code: "P03-TEMPLATE-" + (index + 1), language: "en", name: "Phase 03 " + channel,
    channel, notificationType: "SYSTEM", body: "Synthetic history template", variablesJson: "[]",
    isActive: false, createdAt,
  }));
  [["ka1", "A", "ACKNOWLEDGED"], ["ka2", "A", "PENDING"], ["kb1", "B", "DELIVERED"]].forEach(([key, code, status]) => {
    const candidate = code === "A" ? "ca" : "cb";
    const recipient = models.User.find((user) => user.id === userId(key));
    row("KaryakartaNotification", key, {
      organizationId: orgId(code), senderId: userId(candidate), senderName: userNames[candidate],
      title: "Phase 03 Inbox Fixture " + key, message: "Synthetic worker notification.",
      targetMode: "ONE_ON_ONE", targetSummary: userNames[key], totalTargeted: 1, sentAt: createdAt, createdAt,
    });
    row("KaryakartaNotificationReceipt", key, {
      organizationId: orgId(code), notificationId: uuid("KaryakartaNotification:" + key),
      recipientId: userId(key), recipientName: userNames[key], recipientPhone: recipient.phone, status,
      deliveredAt: status === "PENDING" ? null : createdAt,
      seenAt: status === "ACKNOWLEDGED" ? createdAt : null,
      acknowledgedAt: status === "ACKNOWLEDGED" ? createdAt : null, createdAt,
    });
  });
  [[null, "super"], [null, "super"], ["A", "ca"], ["A", "ka1"], ["B", "cb"], ["B", "kb1"]].forEach(([code, key], index) =>
    row("AuditLog", String(index), {
      organizationId: code ? orgId(code) : null, userId: userId(key), resourceId: code ? orgId(code) : userId(key),
      action: "PHASE03_FIXTURE", resource: code ? "Organization" : "User",
      diff: JSON.stringify({ fixture: version, sequence: index + 1 }), createdAt,
    }),
  );

  return { models, rolePortal };
}

module.exports = { buildFixture, version };

