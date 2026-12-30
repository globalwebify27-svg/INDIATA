const test = require("node:test");
const assert = require("node:assert/strict");
const { electionConfigSchema, geoQuerySchema, geoPathSchema, OnboardCandidateDtoSchema } = require("../dist");

test("custom hierarchies, required paths and bounded pages", () => {
  const config = { code: "CUSTOM", name: "Local election", levelSchemaJson: ["STATE", "DISTRICT", "WARD"] };
  assert.equal(electionConfigSchema.safeParse(config).success, true);
  assert.equal(electionConfigSchema.safeParse({ ...config, levelSchemaJson: ["STATE", "STATE"] }).success, false);
  assert.equal(geoPathSchema.safeParse({ electionType: "CUSTOM", nodeIds: [] }).success, false);
  assert.equal(geoQuerySchema.safeParse({ limit: "201" }).success, false);
  assert.equal(geoQuerySchema.parse({ limit: "25" }).limit, 25);
});

test("legacy strings and optional references survive onboarding validation", () => {
  const dto = { candidateName: "Test Candidate", mobile: "9123456789", partyName: "Independent",
    electionType: "Vidhan Sabha", district: "Pune", constituencyName: "Kasba Peth" };
  assert.equal(OnboardCandidateDtoSchema.parse(dto).geoNodeId, undefined);
  assert.equal(OnboardCandidateDtoSchema.parse({ ...dto, state: "Maharashtra", geoNodeId: "ac" }).geoNodeId, "ac");
  assert.equal(OnboardCandidateDtoSchema.safeParse({ ...dto, geoNodeId: " " }).success, false);
});
