import { PrismaClient } from "@prisma/client";
import { SeedLogger } from "../shared/logger";
import { SeedOptions, SeedResult } from "../shared/types";

const districts = {
  "Andhra Pradesh": "Visakhapatnam",
  "Arunachal Pradesh": "Itanagar",
  "Assam": "Kamrup Metropolitan",
  "Bihar": "Patna",
  "Chhattisgarh": "Raipur",
  "Goa": "North Goa",
  "Gujarat": "Ahmedabad",
  "Haryana": "Gurugram",
  "Himachal Pradesh": "Shimla",
  "Jharkhand": "Ranchi",
  "Karnataka": "Bengaluru Urban",
  "Kerala": "Thiruvananthapuram",
  "Madhya Pradesh": "Bhopal",
  "Maharashtra": "Pune",
  "Manipur": "Imphal West",
  "Meghalaya": "East Khasi Hills",
  "Mizoram": "Aizawl",
  "Nagaland": "Kohima",
  "Odisha": "Khordha",
  "Punjab": "Ludhiana",
  "Rajasthan": "Jaipur",
  "Sikkim": "Gangtok",
  "Tamil Nadu": "Chennai",
  "Telangana": "Hyderabad",
  "Tripura": "West Tripura",
  "Uttar Pradesh": "Lucknow",
  "Uttarakhand": "Dehradun",
  "West Bengal": "Kolkata",
  "Andaman and Nicobar Islands": "South Andaman",
  "Chandigarh": "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu": "Daman",
  "Delhi (NCT)": "New Delhi",
  "Jammu and Kashmir": "Srinagar",
  "Ladakh": "Leh",
  "Lakshadweep": "Lakshadweep",
  "Puducherry": "Puducherry"
};

const paths = [
  ["LOK_SABHA", "Lok Sabha", ["PARLIAMENTARY_CONSTITUENCY", "Pune", "34"], ["ASSEMBLY_CONSTITUENCY", "Kothrud", "210"]],
  ["VIDHAN_SABHA", "Vidhan Sabha", ["ASSEMBLY_CONSTITUENCY", "Pune Cantonment", "214"]],
  ["MUNICIPAL_CORP", "Municipal Corporation", ["CORPORATION", "Pune Municipal Corporation"], ["WARD", "Ward 12"]],
  ["MUNICIPAL_COUNCIL", "Municipal Council", ["COUNCIL", "Baramati"], ["WARD", "Ward 1"]],
  ["ZILLA_PARISHAD", "Zilla Parishad", ["ZILLA_PARISHAD", "Pune Zilla Parishad"], ["GAT", "Haveli"]],
  ["PANCHAYAT_SAMITI", "Panchayat Samiti", ["BLOCK", "Haveli"], ["GAN", "Gan 1"]],
  ["GRAM_PANCHAYAT", "Gram Panchayat", ["BLOCK", "Haveli"], ["VILLAGE", "Kadamwak Wasti"], ["WARD", "Ward 1"]],
  ["MLC", "Legislative Council", ["COUNCIL_CONSTITUENCY", "Pune Graduates"]],
] as const;

export async function seedGeography(prisma: PrismaClient, options?: SeedOptions): Promise<SeedResult> {
  const logger = new SeedLogger("geography", options?.verbose ?? false);
  const codes = paths.map(([code]) => code);
  // Stable codes and empty updates preserve administrator edits on subsequent runs.
  async function node(parentId: string | null, levelType: string, code: string, name: string, elections: string[] = codes) {
    if (options?.dryRun) {
      logger.recordSkipped("GeoLocationNode", name);
      return code;
    }
    const where = { levelType_code: { levelType, code } };
    const existing = await prisma.geoLocationNode.findUnique({ where, select: { id: true } });
    if (existing) {
      logger.recordSkipped("GeoLocationNode", name);
      return existing.id;
    }
    const row = await prisma.geoLocationNode.upsert({
      where,
      create: { parentId, levelType, code, name, electionTypeCodesJson: elections },
      update: {},
    });
    logger.recordInserted("GeoLocationNode", name);
    return row.id;
  }

  for (const [state, district] of Object.entries(districts)) {
    const id = await node(null, "STATE", state, state);
    const districtId = await node(id, "DISTRICT", state + "-" + district, district);
    if (state !== "Maharashtra") continue;

    for (const [sortOrder, [code, name, ...levels]] of paths.entries()) {
      const levelSchemaJson = ["STATE", "DISTRICT", ...levels.map(([level]) => level), "BOOTH"];
      if (options?.dryRun || await prisma.electionTypeConfig.findUnique({ where: { code } })) {
        logger.recordSkipped("ElectionTypeConfig", code);
      } else {
        await prisma.electionTypeConfig.upsert({
          where: { code }, create: { code, name, levelSchemaJson, sortOrder }, update: {},
        });
        logger.recordInserted("ElectionTypeConfig", code);
      }
      let parent = districtId;
      for (const [level, label, number] of [...levels, ["BOOTH", "Booth 1", "1"]]) {
        parent = await node(parent, level!, code + "-" + (number ?? level), label!, [code]);
      }
    }
  }
  logger.printSummary();
  return logger.toResult(true);
}
