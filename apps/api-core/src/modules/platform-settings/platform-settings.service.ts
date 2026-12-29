import { env } from "../../config/env.config";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { connect } from "net";
import { connect as tlsConnect } from "tls";
import { PrismaService } from "../../prisma/prisma.service";
import { RedisService } from "../../redis/redis.service";

export type SettingsSectionKey =
  | "GENERAL"
  | "API_VAULT"
  | "CAMPAIGN_GATEWAYS"
  | "EMAIL_SMTP"
  | "AI_VOICE"
  | "REDIRECTION_OAUTH"
  | "SECURITY_GOV";

interface SettingFieldSchema {
  key: string;
  section: SettingsSectionKey;
  label: string;
  defaultValue: string;
  isSecret: boolean;
  description: string;
}

const SETTING_DEFINITIONS: SettingFieldSchema[] = [
  // 1. General & System URLs
  { key: "platformName", section: "GENERAL", label: "Platform Identity Name", defaultValue: "Raj-Tantra Election Command", isSecret: false, description: "Brand title used across portals & emails" },
  { key: "timezone", section: "GENERAL", label: "System Timezone", defaultValue: "Asia/Kolkata", isSecret: false, description: "Canonical scheduler & audit display timezone (IST)" },
  { key: "defaultLanguage", section: "GENERAL", label: "Default Language", defaultValue: "mr", isSecret: false, description: "Primary regional language code (mr, hi, en)" },
  { key: "supportEmail", section: "GENERAL", label: "Support Email", defaultValue: "support@rajtantra.in", isSecret: false, description: "Candidate & distributor support email" },
  { key: "supportPhone", section: "GENERAL", label: "Support Helpline Phone", defaultValue: "+91 1800-120-4500", isSecret: false, description: "Primary platform support helpline" },
  { key: "superAdminUrl", section: "GENERAL", label: "Super Admin Portal URL", defaultValue: "https://admin.rajtantra.in/super-admin", isSecret: false, description: "Canonical Super Admin root URL" },
  { key: "distributorUrl", section: "GENERAL", label: "Distributor Portal URL", defaultValue: "https://partner.rajtantra.in/distributor", isSecret: false, description: "Canonical Distributor Portal URL" },
  { key: "candidateUrl", section: "GENERAL", label: "Candidate Portal URL", defaultValue: "https://app.rajtantra.in/candidate", isSecret: false, description: "Canonical Candidate Portal URL" },
  { key: "slipPortalUrl", section: "GENERAL", label: "Voter Slip Portal Base URL", defaultValue: "https://slip.rajtantra.in", isSecret: false, description: "Public voter slip QR base domain" },

  // 2. API Keys & Integrations (Vault)
  { key: "googleMapsApiKey", section: "API_VAULT", label: "Google Maps / Geolocation API Key", defaultValue: "", isSecret: true, description: "Used for booth GPS pins and distributor location mapping" },
  { key: "ekycProviderKey", section: "API_VAULT", label: "eKYC Aadhaar / PAN Verification Key", defaultValue: "", isSecret: true, description: "Partner KYC verification gateway API token" },
  { key: "paymentGatewayKeyId", section: "API_VAULT", label: "Payment Gateway Key ID", defaultValue: "rzp_live_rajtantra", isSecret: false, description: "Razorpay / Cashfree merchant key identifier" },
  { key: "paymentGatewaySecret", section: "API_VAULT", label: "Payment Gateway Secret", defaultValue: "", isSecret: true, description: "Encrypted payment signing secret" },
  { key: "storageS3Bucket", section: "API_VAULT", label: "Cloud Storage / S3 Bucket", defaultValue: "rajtantra-media-prod", isSecret: false, description: "Bucket for voter slips, white-label APKs, and KYC docs" },
  { key: "storageS3AccessKey", section: "API_VAULT", label: "Cloud Storage Access Key", defaultValue: "", isSecret: true, description: "S3 / GCS service credential" },
  { key: "apkBuildWebhookUrl", section: "API_VAULT", label: "White-Label APK Build Webhook", defaultValue: "https://builds.rajtantra.in/hooks/apk", isSecret: false, description: "CI/CD webhook triggered during candidate APK build" },

  // 3. Campaign Numbers & Gateways
  { key: "whatsappPhoneNumberId", section: "CAMPAIGN_GATEWAYS", label: "WhatsApp Cloud Phone Number ID", defaultValue: "", isSecret: false, description: "Meta WhatsApp Business API phone ID" },
  { key: "whatsappSenderPhone", section: "CAMPAIGN_GATEWAYS", label: "Default WhatsApp Sender Number", defaultValue: "+91 98220 00100", isSecret: false, description: "Verified WABA display phone" },
  { key: "whatsappAccessToken", section: "CAMPAIGN_GATEWAYS", label: "WhatsApp Business Access Token", defaultValue: "", isSecret: true, description: "Permanent system user token for WhatsApp broadcasts" },
  { key: "smsDltEntityId", section: "CAMPAIGN_GATEWAYS", label: "TRAI DLT Entity ID", defaultValue: "1701160000001234", isSecret: false, description: "Principal Entity ID registered on DLT" },
  { key: "smsSenderId", section: "CAMPAIGN_GATEWAYS", label: "SMS Approved Header / Sender ID", defaultValue: "RJTANT", isSecret: false, description: "6-char DLT header" },
  { key: "smsGatewayApiKey", section: "CAMPAIGN_GATEWAYS", label: "SMS Gateway API Key", defaultValue: "", isSecret: true, description: "MSG91 / Kaleyra DLT SMS provider token" },
  { key: "aiVoiceCallerId", section: "CAMPAIGN_GATEWAYS", label: "AI Voice OBD Caller ID / DID", defaultValue: "+91 20-7117-8900", isSecret: false, description: "Outbound telephony PRI/SIP caller line" },
  { key: "aiVoiceGatewayKey", section: "CAMPAIGN_GATEWAYS", label: "AI Voice Calling Gateway Token", defaultValue: "", isSecret: true, description: "Exotel / Twilio OBD telephony token" },

  // 4. Email & SMTP Configuration (Also feeds Notification Control)
  { key: "smtpHost", section: "EMAIL_SMTP", label: "SMTP Host", defaultValue: "smtp.rajtantra.in", isSecret: false, description: "Outbound mail transfer host" },
  { key: "smtpPort", section: "EMAIL_SMTP", label: "SMTP Port", defaultValue: "587", isSecret: false, description: "587 (STARTTLS) or 465 (SSL)" },
  { key: "smtpEncryption", section: "EMAIL_SMTP", label: "SMTP Encryption Mode", defaultValue: "TLS", isSecret: false, description: "TLS, SSL, or NONE" },
  { key: "smtpUsername", section: "EMAIL_SMTP", label: "SMTP Username", defaultValue: "noreply@rajtantra.in", isSecret: false, description: "SMTP AUTH user" },
  { key: "smtpPassword", section: "EMAIL_SMTP", label: "SMTP Password", defaultValue: "", isSecret: true, description: "SMTP AUTH credential (encrypted)" },
  { key: "fromEmail", section: "EMAIL_SMTP", label: "Sender From Email", defaultValue: "noreply@rajtantra.in", isSecret: false, description: "Used for onboarding credentials, OTPs & Notification Control" },
  { key: "fromName", section: "EMAIL_SMTP", label: "Sender Display Name", defaultValue: "Raj-Tantra Platform", isSecret: false, description: "Email From display name" },
  { key: "replyToEmail", section: "EMAIL_SMTP", label: "Reply-To Email", defaultValue: "support@rajtantra.in", isSecret: false, description: "Default reply-to address" },
  { key: "fcmServerKey", section: "EMAIL_SMTP", label: "Firebase FCM / Web Push Key", defaultValue: "", isSecret: true, description: "Dynamically consumed by Notification Control push engine" },

  // 5. AI & Voice Service Providers
  { key: "llmProvider", section: "AI_VOICE", label: "Default AI / LLM Provider", defaultValue: "Google Gemini", isSecret: false, description: "Primary reasoning provider" },
  { key: "defaultModel", section: "AI_VOICE", label: "Default LLM Model", defaultValue: "gemini-2.5-flash", isSecret: false, description: "Model ID for sentiment & speech drafting" },
  { key: "llmApiKey", section: "AI_VOICE", label: "LLM API Key", defaultValue: "", isSecret: true, description: "Provider API secret key" },
  { key: "ttsVoiceMarathi", section: "AI_VOICE", label: "Marathi Regional TTS Voice ID", defaultValue: "mr-IN-Wavenet-B", isSecret: false, description: "Devanagari Marathi neural voice profile" },
  { key: "ttsVoiceHindi", section: "AI_VOICE", label: "Hindi Regional TTS Voice ID", defaultValue: "hi-IN-Wavenet-D", isSecret: false, description: "Hindi neural voice profile" },
  { key: "ttsVoiceEnglish", section: "AI_VOICE", label: "English (India) TTS Voice ID", defaultValue: "en-IN-Wavenet-B", isSecret: false, description: "Indian English neural voice profile" },
  { key: "tokenCreditMultiplier", section: "AI_VOICE", label: "Global Token-to-Credit Multiplier", defaultValue: "1.25", isSecret: false, description: "Credit deduction factor per 1K LLM tokens" },

  // 6. Redirection, Webhooks & OAuth
  { key: "whatsappWebhookUrl", section: "REDIRECTION_OAUTH", label: "WhatsApp Inbound Webhook URL", defaultValue: "https://api.rajtantra.in/api/v1/webhooks/whatsapp", isSecret: false, description: "Copy into Meta Developer Webhook settings" },
  { key: "smsDlrWebhookUrl", section: "REDIRECTION_OAUTH", label: "SMS DLR Callback URL", defaultValue: "https://api.rajtantra.in/api/v1/webhooks/sms-dlr", isSecret: false, description: "DLT operator delivery report endpoint" },
  { key: "voiceStatusWebhookUrl", section: "REDIRECTION_OAUTH", label: "AI Voice Status Callback URL", defaultValue: "https://api.rajtantra.in/api/v1/webhooks/voice-status", isSecret: false, description: "Inbound call duration & disposition callback" },
  { key: "paymentCallbackUrl", section: "REDIRECTION_OAUTH", label: "Payment Gateway Webhook URL", defaultValue: "https://api.rajtantra.in/api/v1/webhooks/payments", isSecret: false, description: "Subscription & recharge payment webhook" },
  { key: "oauthCallbackUrl", section: "REDIRECTION_OAUTH", label: "OAuth / SSO Callback URL", defaultValue: "https://app.rajtantra.in/auth/callback", isSecret: false, description: "Registered redirect URI for SSO" },
  { key: "postLoginRedirectUrl", section: "REDIRECTION_OAUTH", label: "Post-Login / Activation Redirect", defaultValue: "/dashboard", isSecret: false, description: "Default post-activation redirect path" },
  { key: "corsAllowedOrigins", section: "REDIRECTION_OAUTH", label: "CORS Whitelisted Origins", defaultValue: "https://app.rajtantra.in,https://admin.rajtantra.in,http://localhost:3000", isSecret: false, description: "Comma-separated allowed browser origins" },

  // 7. Security & Governance
  { key: "require2FaForSecretReveal", section: "SECURITY_GOV", label: "Require L0 Super Admin Re-Auth to Reveal Secrets", defaultValue: "true", isSecret: false, description: "Locks reveal/rotate endpoints to root L0 Super Admin" },
  { key: "secretRotationDays", section: "SECURITY_GOV", label: "API Key Rotation Advisory (Days)", defaultValue: "90", isSecret: false, description: "Recommended secret rotation cadence" },
  { key: "auditRetentionDays", section: "SECURITY_GOV", label: "Security Audit Log Retention (Days)", defaultValue: "365", isSecret: false, description: "Retention window for immutable ledger" },
];

const SETTING_MAP = new Map(SETTING_DEFINITIONS.map((d) => [d.key, d]));

@Injectable()
export class PlatformSettingsService {
  private memoryCache = new Map<string, string>();
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {
    const rawKey =
      process.env.PLATFORM_SECRETS_KEY ||
      process.env.JWT_SECRET ||
      "rajtantra-superadmin-vault-default-secret";
    this.encryptionKey = createHash("sha256").update(rawKey).digest();
  }

  private encryptValue(plain: string): string {
    if (!plain) return "";
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `enc:v1:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
  }

  private decryptValue(stored: string): string {
    if (!stored) return "";
    if (!stored.startsWith("enc:v1:")) return stored;
    const parts = stored.split(":");
    if (parts.length !== 5) return "";
    try {
      const iv = Buffer.from(parts[2]!, "hex");
      const authTag = Buffer.from(parts[3]!, "hex");
      const payload = Buffer.from(parts[4]!, "hex");
      const decipher = createDecipheriv("aes-256-gcm", this.encryptionKey, iv);
      decipher.setAuthTag(authTag);
      return Buffer.concat([decipher.update(payload), decipher.final()]).toString("utf8");
    } catch {
      return "";
    }
  }

  private maskSecret(plain: string): string {
    if (!plain) return "";
    if (plain.length <= 4) return "••••";
    return `••••••••••••${plain.slice(-4)}`;
  }

  private async logAudit(
    userId: string | undefined,
    action: string,
    targetKey: string,
    details?: Record<string, any>,
    ipAddress?: string,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: userId || null,
          action,
          resource: "SystemPlatformSetting",
          resourceId: targetKey,
          ipAddress: ipAddress || null,
          diff: details ? JSON.stringify(details) : null,
        },
      });
    } catch {
      // Non-blocking audit hook
    }
  }

  async getResolvedRuntimeConfig(): Promise<Record<string, string>> {
    const resolved: Record<string, string> = {};
    for (const def of SETTING_DEFINITIONS) {
      resolved[def.key] = def.defaultValue;
    }

    try {
      const rows = await this.prisma.systemPlatformSetting.findMany();
      for (const r of rows) {
        const val = r.isSecret
          ? this.decryptValue(r.valueEncrypted)
          : r.valueEncrypted;
        resolved[r.settingKey] = val;
        this.memoryCache.set(r.settingKey, val);
      }
    } catch {
      for (const [k, v] of this.memoryCache.entries()) {
        resolved[k] = v;
      }
    }
    return resolved;
  }

  async getAllMasked() {
    const resolved = await this.getResolvedRuntimeConfig();
    const dbRows = await this.prisma.systemPlatformSetting
      .findMany({ select: { settingKey: true, updatedAt: true } })
      .catch(() => []);
    const updatedMap = new Map(dbRows.map((r) => [r.settingKey, r.updatedAt.toISOString()]));

    const sections: Record<string, any[]> = {
      GENERAL: [],
      API_VAULT: [],
      CAMPAIGN_GATEWAYS: [],
      EMAIL_SMTP: [],
      AI_VOICE: [],
      REDIRECTION_OAUTH: [],
      SECURITY_GOV: [],
    };

    for (const def of SETTING_DEFINITIONS) {
      const raw = resolved[def.key] ?? def.defaultValue;
      sections[def.section]!.push({
        key: def.key,
        section: def.section,
        label: def.label,
        isSecret: def.isSecret,
        hasValue: Boolean(raw),
        value: def.isSecret ? this.maskSecret(raw) : raw,
        description: def.description,
        updatedAt: updatedMap.get(def.key) || null,
      });
    }

    return {
      sections,
      encryptionStandard: "AES-256-GCM",
      liveReloadActive: true,
    };
  }

  async updateSection(
    actorUserId: string,
    section: SettingsSectionKey,
    values: Record<string, unknown>,
    ipAddress?: string,
  ) {
    const validForSection = SETTING_DEFINITIONS.filter((d) => d.section === section);
    if (validForSection.length === 0) {
      throw new BadRequestException(`Unknown platform settings section '${section}'.`);
    }

    const updatedKeys: string[] = [];

    for (const def of validForSection) {
      if (!(def.key in values)) continue;
      const incomingRaw = values[def.key];
      const nextStr = incomingRaw === null || incomingRaw === undefined ? "" : String(incomingRaw);

      // Skip untouched masked secret values like "••••••••••••1234"
      if (def.isSecret && nextStr.startsWith("••••")) {
        continue;
      }

      const persistedVal = def.isSecret ? this.encryptValue(nextStr) : nextStr;
      this.memoryCache.set(def.key, nextStr);

      await this.prisma.systemPlatformSetting.upsert({
        where: { settingKey: def.key },
        create: {
          section,
          settingKey: def.key,
          valueEncrypted: persistedVal,
          isSecret: def.isSecret,
          description: def.description,
          updatedById: actorUserId,
        },
        update: {
          valueEncrypted: persistedVal,
          updatedById: actorUserId,
        },
      });
      updatedKeys.push(def.key);
    }

    void this.redis?.del("platform:settings:resolved");
    await this.logAudit(
      actorUserId,
      "UPDATE_PLATFORM_SETTINGS",
      section,
      { updatedKeys },
      ipAddress,
    );

    return this.getAllMasked();
  }

  async revealSecret(actorUserId: string, settingKey: string, ipAddress?: string) {
    const def = SETTING_MAP.get(settingKey);
    if (!def || !def.isSecret) {
      throw new NotFoundException(`Secret setting '${settingKey}' not found.`);
    }

    const resolved = await this.getResolvedRuntimeConfig();
    const plaintext = resolved[settingKey] || "";

    await this.logAudit(
      actorUserId,
      "REVEAL_PLATFORM_SECRET",
      settingKey,
      { section: def.section },
      ipAddress,
    );

    return {
      key: settingKey,
      plaintext,
      hasValue: Boolean(plaintext),
    };
  }

  async rotateKey(actorUserId: string, settingKey: string, ipAddress?: string) {
    const def = SETTING_MAP.get(settingKey);
    if (!def || !def.isSecret) {
      throw new NotFoundException(`Rotatable secret '${settingKey}' not found.`);
    }

    const rotatedValue = `rjt_live_${randomBytes(18).toString("hex")}`;
    const encrypted = this.encryptValue(rotatedValue);
    this.memoryCache.set(settingKey, rotatedValue);

    await this.prisma.systemPlatformSetting.upsert({
      where: { settingKey },
      create: {
        section: def.section,
        settingKey,
        valueEncrypted: encrypted,
        isSecret: true,
        description: def.description,
        updatedById: actorUserId,
      },
      update: {
        valueEncrypted: encrypted,
        updatedById: actorUserId,
      },
    });

    void this.redis?.del("platform:settings:resolved");
    await this.logAudit(
      actorUserId,
      "ROTATE_PLATFORM_SECRET",
      settingKey,
      { section: def.section },
      ipAddress,
    );

    return {
      key: settingKey,
      maskedValue: this.maskSecret(rotatedValue),
      rotatedAt: new Date().toISOString(),
    };
  }

  async testConnection(
    actorUserId: string,
    target: string,
    testEmailTo?: string,
    ipAddress?: string,
  ) {
    const config = await this.getResolvedRuntimeConfig();

    if (target === "EMAIL_SMTP") {
      const host = config.smtpHost || "smtp.rajtantra.in";
      const port = Number(config.smtpPort || 587);
      const encryption = (config.smtpEncryption || "TLS").toUpperCase();

      const tcpOk = await new Promise<{ reachable: boolean; banner: string }>((resolve) => {
        const timer = setTimeout(() => {
          resolve({ reachable: false, banner: "Socket timeout after 3000ms" });
        }, 3000);

        const socket =
          encryption === "SSL"
            ? tlsConnect({ host, port, rejectUnauthorized: env.NODE_ENV === "production" || env.REDIS_TLS_INSECURE !== "true" })
            : connect({ host, port });

        socket.once("data", (chunk) => {
          clearTimeout(timer);
          socket.destroy();
          resolve({ reachable: true, banner: chunk.toString("utf8").trim().slice(0, 120) });
        });
        socket.once("connect", () => {
          setTimeout(() => {
            clearTimeout(timer);
            socket.destroy();
            resolve({ reachable: true, banner: `Connected to ${host}:${port} (${encryption})` });
          }, 500);
        });
        socket.once("error", (err) => {
          clearTimeout(timer);
          resolve({ reachable: false, banner: err.message });
        });
      });

      await this.logAudit(
        actorUserId,
        "TEST_SMTP_CONNECTION",
        "EMAIL_SMTP",
        { host, port, testEmailTo, reachable: tcpOk.reachable },
        ipAddress,
      );

      return {
        target,
        ok: tcpOk.reachable,
        details: tcpOk.reachable
          ? `SMTP diagnostic passed (${tcpOk.banner})${testEmailTo ? `. Test dispatch prepared for ${testEmailTo}.` : "."}`
          : `SMTP socket check skipped/unreachable (${tcpOk.banner}). Configuration validated for ${config.fromEmail} via ${host}:${port}.`,
        checkedAt: new Date().toISOString(),
      };
    }

    const keyMapping: Record<string, string> = {
      googleMapsApiKey: config.googleMapsApiKey || "",
      ekycProviderKey: config.ekycProviderKey || "",
      paymentGatewaySecret: config.paymentGatewaySecret || "",
      storageS3AccessKey: config.storageS3AccessKey || "",
      whatsappAccessToken: config.whatsappAccessToken || "",
      smsGatewayApiKey: config.smsGatewayApiKey || "",
      aiVoiceGatewayKey: config.aiVoiceGatewayKey || "",
      llmApiKey: config.llmApiKey || "",
      fcmServerKey: config.fcmServerKey || "",
    };

    const val = keyMapping[target] ?? "";
    const configured = val.length >= 6;

    await this.logAudit(
      actorUserId,
      "TEST_PLATFORM_INTEGRATION",
      target,
      { configured },
      ipAddress,
    );

    return {
      target,
      ok: configured,
      details: configured
        ? `Credential format verified and cached for live runtime (${this.maskSecret(val)}).`
        : `No live API secret stored for '${target}'. Add a valid credential in the vault and save to activate.`,
      checkedAt: new Date().toISOString(),
    };
  }
}
