import { randomBytes } from "node:crypto";

const TEMP_PASSWORD_CHARSET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** Generates a random 12-character temporary password without ambiguous characters. */
export function generateTemporaryPassword(): string {
  const bytes = randomBytes(8);
  let suffix = "";
  for (let i = 0; i < bytes.length; i++) {
    suffix += TEMP_PASSWORD_CHARSET[bytes[i]! % TEMP_PASSWORD_CHARSET.length];
  }
  return `Ind@${suffix}`;
}

export function isNonProductionEnv(): boolean {
  return process.env.NODE_ENV !== "production";
}

/** Logs generated initial candidate login credentials to the terminal in non-production environments only. */
export function logDevCandidateCredentials(params: {
  orgName: string;
  candidateName: string;
  email?: string;
  phone?: string;
  tempPassword: string;
}): void {
  if (!isNonProductionEnv()) return;

  const divider = "=".repeat(72);
  console.info(`
${divider}
[INDIATA DEV CREDENTIALS] CANDIDATE PORTAL ACCESS PROVISIONED
Organization:   ${params.orgName}
Candidate Name: ${params.candidateName}
Login Email:    ${params.email || "N/A"}
Login Phone:    ${params.phone || "N/A"}
Temp Password:  ${params.tempPassword}
Note:           Shown only in non-production mode. Use Dispatch Credentials for OTP reset in production.
${divider}
`);
}
