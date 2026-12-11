import { Injectable } from "@nestjs/common";
import { env } from "../../config/env.config";

export interface WhatsAppDispatchResult {
  confirmed: boolean;
  providerMessageId?: string;
  error?: string;
}

@Injectable()
export class WhatsappProviderService {
  normalizeIndianMobile(raw?: string | null): string | null {
    if (!raw) return null;
    const digits = raw.replace(/\D/g, "");
    const tenDigits =
      digits.length === 12 && digits.startsWith("91")
        ? digits.slice(2)
        : digits.length === 11 && digits.startsWith("0")
          ? digits.slice(1)
          : digits;
    return /^[6-9]\d{9}$/.test(tenDigits) ? tenDigits : null;
  }

  formatLowCrowdMessage(boothNumber?: string | null): string {
    const boothLabel = boothNumber?.trim() || "Assigned";
    return `Booth ${boothLabel} crowd is low, come and vote!`;
  }

  buildWaMeUrl(digits10: string, message: string): string {
    return `https://wa.me/91${digits10}?text=${encodeURIComponent(message)}`;
  }

  isConfigured(): boolean {
    const provider = (process.env.WHATSAPP_PROVIDER ?? env.WHATSAPP_PROVIDER).trim();
    const token = (process.env.WHATSAPP_ACCESS_TOKEN ?? env.WHATSAPP_ACCESS_TOKEN).trim();
    const phoneNumberId = (
      process.env.WHATSAPP_PHONE_NUMBER_ID ?? env.WHATSAPP_PHONE_NUMBER_ID
    ).trim();

    if (!provider || !token) return false;
    if (provider === "META_CLOUD" && !phoneNumberId) return false;
    return true;
  }

  async sendLowCrowdAlertMessage(
    digits10: string,
    message: string,
    boothNumber?: string | null,
  ): Promise<WhatsAppDispatchResult> {
    if (!this.isConfigured()) {
      return {
        confirmed: false,
        error:
          "WhatsApp Business API credentials are not configured (set WHATSAPP_PROVIDER, WHATSAPP_ACCESS_TOKEN, and WHATSAPP_PHONE_NUMBER_ID).",
      };
    }

    const provider = (process.env.WHATSAPP_PROVIDER ?? env.WHATSAPP_PROVIDER).trim();
    const apiUrl = (process.env.WHATSAPP_API_URL ?? env.WHATSAPP_API_URL).replace(/\/+$/, "");
    const token = (process.env.WHATSAPP_ACCESS_TOKEN ?? env.WHATSAPP_ACCESS_TOKEN).trim();
    const phoneNumberId = (
      process.env.WHATSAPP_PHONE_NUMBER_ID ?? env.WHATSAPP_PHONE_NUMBER_ID
    ).trim();
    const templateName = (
      process.env.WHATSAPP_TEMPLATE_NAME ?? env.WHATSAPP_TEMPLATE_NAME
    ).trim();

    const endpoint =
      provider === "META_CLOUD" ? `${apiUrl}/${phoneNumberId}/messages` : apiUrl;

    const payload =
      provider === "META_CLOUD"
        ? {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: `91${digits10}`,
            type: "text",
            text: {
              preview_url: false,
              body: message,
            },
            metadata: {
              templateName,
              boothNumber: boothNumber || "",
            },
          }
        : {
            to: `91${digits10}`,
            message,
            templateName,
            boothNumber: boothNumber || "",
          };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const bodyText = await response.text();
      let parsed: Record<string, any> | null = null;
      try {
        parsed = bodyText ? (JSON.parse(bodyText) as Record<string, any>) : null;
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        const providerError =
          parsed?.error?.message ||
          parsed?.message ||
          `WhatsApp provider returned HTTP ${response.status}`;
        return { confirmed: false, error: providerError };
      }

      const providerMessageId =
        parsed?.messages?.[0]?.id || parsed?.messageId || parsed?.id;

      if (!providerMessageId) {
        return {
          confirmed: false,
          error: "Provider accepted HTTP request without returning a confirmation message ID.",
        };
      }

      return {
        confirmed: true,
        providerMessageId: String(providerMessageId),
      };
    } catch (err) {
      return {
        confirmed: false,
        error: err instanceof Error ? err.message : "Network error calling WhatsApp provider",
      };
    }
  }
}
