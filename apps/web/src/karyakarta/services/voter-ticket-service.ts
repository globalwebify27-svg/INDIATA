import {
  VoterRecord,
  IssueTicket,
} from "../types/karyakarta.types";
import { centralVoterStore, VoterSearchResult } from "@/lib/voters/central-voter-store";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { mapDbVoterToRecord } from "../utils/map-db-voter";

export interface CreateVoterResponse {
  success: boolean;
  data?: VoterRecord;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  isDuplicateWarning?: boolean;
}

export interface CreateTicketResponse {
  success: boolean;
  data?: IssueTicket;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

export class VoterTicketService {
  // Search voters using exact and fuzzy matching
  public static async searchVoters(
    query: string,
    options?: { booth?: string; organizationId?: string; limit?: number; signal?: AbortSignal }
  ): Promise<VoterSearchResult[]> {
    if (!query.trim()) return [];
    if (!IS_DEV_PREVIEW) {
      const term = query.trim();
      const params = new URLSearchParams({ limit: String(options?.limit ?? 10) });
      // Use the same indexed EPIC lookup as Search Voter.
      if (/^[a-z]{3}\d{3,}$/i.test(term)) params.set("epicId", term.toUpperCase());
      else params.set("q", term);
      if (options?.booth && options.booth !== "all") params.set("boothNumber", options.booth.replace(/^#/, ""));
      const { data } = await apiFetch<{ voters: any[] }>(`/voters?${params}`, { signal: options?.signal });
      return data.voters.map((record) => ({ voter: mapDbVoterToRecord(record), matchType: "fuzzy", score: 1, matchedOn: "Electoral roll" }));
    }

    try {
      const params = new URLSearchParams({ q: query.trim() });
      if (options?.booth && options.booth !== "all") params.append("booth", options.booth);
      if (options?.organizationId) params.append("organizationId", options.organizationId);
      if (options?.limit) params.append("limit", options.limit.toString());

      const res = await fetch(`/api/voters?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          return json.data;
        }
      }
    } catch {
      // Fallback to in-memory store if network/SSR issue
    }

    // Direct store fallback
    const boothNumbers = options?.booth && options.booth !== "all" ? [options.booth] : undefined;
    return centralVoterStore.searchVoters(query, {
      organizationId: options?.organizationId,
      boothNumbers,
      limit: options?.limit ?? 10,
    });
  }

  // Create new voter profile (all fields optional)
  public static async createVoter(
    voterData: Partial<VoterRecord>,
    context?: { karyakartaId?: string; organizationId?: string }
  ): Promise<CreateVoterResponse> {
    if (!IS_DEV_PREVIEW) {
      return { success: false, error: "A candidate administrator must add new voters to the live electoral roll." };
    }
    try {
      const res = await fetch("/api/voters", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(context?.karyakartaId ? { "x-karyakarta-id": context.karyakartaId } : {}),
          ...(context?.organizationId ? { "x-organization-id": context.organizationId } : {}),
        },
        body: JSON.stringify(voterData),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        return {
          success: true,
          data: json.data,
          isDuplicateWarning: json.isDuplicateWarning,
        };
      }

      if (json.fieldErrors) {
        return {
          success: false,
          error: json.error || "Please correct highlighted fields.",
          fieldErrors: json.fieldErrors,
        };
      }

      return {
        success: false,
        error: json.error || "Failed to create voter profile.",
      };
    } catch {
      // Direct store fallback
      try {
        const result = centralVoterStore.createVoter(voterData, context);
        return {
          success: true,
          data: result.voter,
          isDuplicateWarning: result.isDuplicateWarning,
        };
      } catch (err: unknown) {
        return {
          success: false,
          error: (err as Error)?.message || "Failed to save voter record.",
        };
      }
    }
  }

  // Create issue ticket
  public static async createTicket(
    ticketData: Partial<IssueTicket>,
    context?: { karyakartaId?: string; karyakartaName?: string; organizationId?: string }
  ): Promise<CreateTicketResponse> {
    if (!IS_DEV_PREVIEW) {
      try {
        const { data } = await apiFetch<IssueTicket>("/tickets", {
          method: "POST",
          body: JSON.stringify({
            voterId: ticketData.voterId || undefined,
            voterName: ticketData.voterName,
            voterPhone: ticketData.voterPhone || undefined,
            voterBooth: ticketData.voterBooth,
            category: ticketData.category,
            title: ticketData.title,
            description: ticketData.description,
            priority: ticketData.priority,
            location: ticketData.location,
            assignedTo: ticketData.assignedTo,
          }),
        });
        return { success: true, data };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : "Unable to register the ticket." };
      }
    }
    try {
      const res = await fetch("/api/issues", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(context?.karyakartaId ? { "x-karyakarta-id": context.karyakartaId } : {}),
          ...(context?.karyakartaName ? { "x-karyakarta-name": context.karyakartaName } : {}),
          ...(context?.organizationId ? { "x-organization-id": context.organizationId } : {}),
        },
        body: JSON.stringify(ticketData),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        return {
          success: true,
          data: json.data,
        };
      }

      return {
        success: false,
        error: json.error || "Failed to register grievance ticket.",
        fieldErrors: json.fieldErrors,
      };
    } catch {
      // Direct store fallback
      try {
        const ticket = centralVoterStore.createTicket(ticketData, context);
        return {
          success: true,
          data: ticket,
        };
      } catch (err: unknown) {
        return {
          success: false,
          error: (err as Error)?.message || "Failed to create issue ticket.",
        };
      }
    }
  }

  // Update ticket status or follow up
  public static async updateTicket(
    ticketId: string,
    updates: Partial<IssueTicket>,
    followUpNote?: { author: string; note: string }
  ): Promise<boolean> {
    if (!IS_DEV_PREVIEW) {
      const { success } = await apiFetch(`/tickets/${encodeURIComponent(ticketId)}`, {
        method: "PATCH",
        body: JSON.stringify({ ...updates, resolutionNotes: followUpNote?.note ?? updates.resolutionNotes ?? undefined }),
      });
      return success;
    }
    try {
      const res = await fetch(`/api/issues/${ticketId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...updates, followUpNote }),
      });
      const json = await res.json();
      return json.success;
    } catch {
      centralVoterStore.updateTicket(ticketId, updates, followUpNote);
      return true;
    }
  }
}
