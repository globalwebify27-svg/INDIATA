import type { CandidateRequestItem } from "../types/superadmin.types";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";

async function callSuperAdminEndpoint<T = any>(
  corePath: string,
  fallbackPath: string,
  init?: RequestInit,
): Promise<{ success: boolean; data: T; [key: string]: any }> {
  if (!IS_DEV_PREVIEW) return apiFetch<T>(corePath, init);

  const fallbackRes = await fetch(fallbackPath, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  return fallbackRes.json();
}

export const superAdminApi = {
  // Dashboard
  async getDashboardOverview() {
    return callSuperAdminEndpoint("/superadmin/dashboard", "/api/superadmin/dashboard");
  },

  async getCommandOverview() {
    return callSuperAdminEndpoint(
      "/superadmin/dashboard/command-overview",
      "/api/superadmin/dashboard",
    );
  },

  async getCandidateKaryakartas(candidateId: string) {
    return apiFetch<{
      organizationId: string;
      candidateOrgName: string;
      constituencyName: string;
      karyakartas: Array<{
        id: string;
        name: string;
        phone: string;
        email?: string | null;
        status: string;
        hasAiSeat: boolean;
        assignedBooths: string[];
        extraPermissions: string[];
        lastLoginAt?: string | null;
      }>;
    }>(`/superadmin/candidates/${encodeURIComponent(candidateId)}/karyakartas`);
  },

  async toggleCandidateAiAccess(candidateId: string, enabled: boolean) {
    return apiFetch<{ id: string; hasAiMode: boolean; aiSeatsLimit: number }>(
      `/superadmin/candidates/${encodeURIComponent(candidateId)}/ai-access`,
      {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      },
    );
  },

  async getPendingApprovals() {
    return callSuperAdminEndpoint(
      "/superadmin/dashboard/pending-approvals",
      "/api/superadmin/dashboard/pending-approvals",
    );
  },

  async handlePendingApproval(id: string, action: "approve" | "reject" | "verify") {
    return callSuperAdminEndpoint(
      "/superadmin/dashboard/pending-approvals",
      "/api/superadmin/dashboard/pending-approvals",
      {
        method: "POST",
        body: JSON.stringify({ id, action }),
      },
    );
  },

  // Organizations
  async getOrganizations(params?: { status?: string; electionType?: string; search?: string }) {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.electionType) query.set("electionType", params.electionType);
    if (params?.search) query.set("search", params.search);
    const qs = query.toString() ? `?${query.toString()}` : "";
    return callSuperAdminEndpoint(
      `/superadmin/organizations${qs}`,
      `/api/superadmin/organizations${qs}`,
    );
  },

  async addOrganization(data: any) {
    return callSuperAdminEndpoint(
      "/superadmin/organizations",
      "/api/superadmin/organizations",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
  },

  async updateOrganization(id: string, data: any) {
    return callSuperAdminEndpoint(
      `/superadmin/organizations/${id}`,
      `/api/superadmin/organizations/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify(data),
      },
    );
  },

  async updateOrganizationStatus(id: string, status: string, reason?: string) {
    return callSuperAdminEndpoint(
      `/superadmin/organizations/${id}/status`,
      `/api/superadmin/organizations/${id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status, reason }),
      },
    );
  },

  // Candidates
  async getCandidates(params?: {
    party?: string;
    electionType?: string;
    status?: string;
    search?: string;
  }) {
    const query = new URLSearchParams();
    if (params?.party) query.set("party", params.party);
    if (params?.electionType) query.set("electionType", params.electionType);
    if (params?.status) query.set("status", params.status);
    if (params?.search) query.set("search", params.search);
    const qs = query.toString() ? `?${query.toString()}` : "";
    return callSuperAdminEndpoint(
      `/superadmin/candidates${qs}`,
      `/api/superadmin/candidates${qs}`,
    );
  },

  async addCandidate(data: any) {
    return callSuperAdminEndpoint(
      "/superadmin/candidates",
      "/api/superadmin/candidates",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
  },

  async toggleCandidateStatus(id: string) {
    return callSuperAdminEndpoint(
      `/superadmin/candidates/${id}`,
      `/api/superadmin/candidates/${id}`,
      { method: "PATCH" },
    );
  },

  async getCandidateProfile(id: string) {
    return apiFetch<any>(`/superadmin/candidates/${encodeURIComponent(id)}/profile`);
  },

  async updateCandidateProfile(id: string, payload: Record<string, any>) {
    return apiFetch<any>(`/superadmin/candidates/${encodeURIComponent(id)}/profile`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async updateCandidateKaryakarta(
    candidateId: string,
    karyakartaId: string,
    payload: {
      status?: "ACTIVE" | "SUSPENDED" | "BLOCKED";
      hasAiSeat?: boolean;
      assignedBooths?: string[];
      extraPermissions?: string[];
      resetActivationKey?: boolean;
    },
  ) {
    return apiFetch<any>(
      `/superadmin/candidates/${encodeURIComponent(candidateId)}/karyakartas/${encodeURIComponent(karyakartaId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
  },

  async uploadBrandingAsset(file: File) {
    const body = new FormData();
    body.append("file", file);
    return apiFetch<{ url: string; fileName: string }>("/superadmin/uploads/branding", {
      method: "POST",
      body,
    });
  },

  async getCandidateRequests() {
    return callSuperAdminEndpoint<CandidateRequestItem[]>(
      "/superadmin/candidates/requests",
      "/api/superadmin/candidates/requests",
    );
  },

  async handleCandidateRequest(id: string, action: "approve" | "decline") {
    return callSuperAdminEndpoint<{ id: string; status: string }>(
      "/superadmin/candidates/requests",
      "/api/superadmin/candidates/requests",
      {
        method: "POST",
        body: JSON.stringify({ id, action }),
      },
    );
  },

  // Enquiries
  async getEnquiries() {
    return callSuperAdminEndpoint("/superadmin/enquiries", "/api/superadmin/enquiries");
  },

  async updateEnquiryStatus(id: string, status: string, remarks?: string) {
    return callSuperAdminEndpoint(
      "/superadmin/enquiries",
      "/api/superadmin/enquiries",
      {
        method: "PATCH",
        body: JSON.stringify({ id, status, remarks }),
      },
    );
  },

  // Distributors
  async getDistributors(search?: string) {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return callSuperAdminEndpoint(
      `/superadmin/distributors${qs}`,
      `/api/superadmin/distributors${qs}`,
    );
  },

  async addDistributor(data: any) {
    return callSuperAdminEndpoint(
      "/superadmin/distributors",
      "/api/superadmin/distributors",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
  },

  async resendDistributorCredentials(
    id: string,
    channel: "whatsapp" | "email" | "both",
  ) {
    return apiFetch<{
      dispatched: boolean;
      channel: string;
      loginUrl: string;
      username: string;
      tempPassword?: string;
    }>(`/superadmin/distributors/${encodeURIComponent(id)}/resend-credentials`, {
      method: "POST",
      body: JSON.stringify({ channel }),
    });
  },

  async toggleDistributorStatus(id: string) {
    return callSuperAdminEndpoint(
      `/superadmin/distributors/${id}/status`,
      `/api/superadmin/distributors/${id}/status`,
      { method: "PATCH" },
    );
  },

  async getDistributorApplications(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return apiFetch<any[]>(`/superadmin/distributors/applications${qs}`);
  },

  async reviewDistributorApplication(
    id: string,
    payload: {
      action: "APPROVE" | "UNDER_REVIEW" | "MORE_INFO_REQUIRED" | "REJECT" | "SUSPEND";
      flaggedFields?: string[];
      adminRemarks?: string;
      reason?: string;
    },
  ) {
    return apiFetch<any>(`/superadmin/distributors/${encodeURIComponent(id)}/review`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async getDistributorKycFile(
    id: string,
    docType: "aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque",
  ) {
    return apiFetch<{ fileName: string; mimeType: string; dataUrl: string }>(
      `/superadmin/distributors/${encodeURIComponent(id)}/kyc-file/${docType}`,
    );
  },

  async getDistributorRequests() {
    if (!IS_DEV_PREVIEW) throw new Error("This operation is unavailable on the live API.");
    const res = await fetch("/api/superadmin/distributors/requests");
    return res.json();
  },

  async handleDistributorRequest(id: string, action: "approve" | "decline") {
    if (!IS_DEV_PREVIEW) throw new Error("This operation is unavailable on the live API.");
    const res = await fetch("/api/superadmin/distributors/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    return res.json();
  },

  async getSettlements() {
    return callSuperAdminEndpoint(
      "/superadmin/distributors/settlements",
      "/api/superadmin/distributors/settlements",
    );
  },

  async verifySettlement(id: string) {
    return callSuperAdminEndpoint(
      "/superadmin/distributors/settlements",
      "/api/superadmin/distributors/settlements",
      {
        method: "POST",
        body: JSON.stringify({ id }),
      },
    );
  },

  // Campaigns
  async getCampaigns() {
    return callSuperAdminEndpoint("/superadmin/campaigns", "/api/superadmin/campaigns");
  },

  async getCampaignTelemetry(filters?: {
    channel?: string;
    candidateId?: string;
    distributorId?: string;
    status?: string;
    electionType?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const q = new URLSearchParams();
    if (filters?.channel && filters.channel !== "ALL") q.set("channel", filters.channel);
    if (filters?.candidateId && filters.candidateId !== "ALL") q.set("candidateId", filters.candidateId);
    if (filters?.distributorId && filters.distributorId !== "ALL") q.set("distributorId", filters.distributorId);
    if (filters?.status && filters.status !== "ALL") q.set("status", filters.status);
    if (filters?.electionType && filters.electionType !== "ALL") q.set("electionType", filters.electionType);
    if (filters?.fromDate) q.set("fromDate", filters.fromDate);
    if (filters?.toDate) q.set("toDate", filters.toDate);
    const qs = q.toString() ? `?${q.toString()}` : "";
    return apiFetch<any>(`/superadmin/campaigns/telemetry${qs}`);
  },

  async toggleCandidateChannelAccess(
    orgId: string,
    channel: "WHATSAPP" | "SMS" | "AI_VOICE",
    enabled: boolean,
  ) {
    return apiFetch<any>(`/superadmin/campaigns/channels/${encodeURIComponent(orgId)}`, {
      method: "PATCH",
      body: JSON.stringify({ channel, enabled }),
    });
  },

  async rechargeCandidateChannel(
    orgId: string,
    payload: {
      channel: "WHATSAPP" | "SMS" | "AI_VOICE" | "COMBO";
      whatsappCredits?: number;
      smsCredits?: number;
      voiceMinutes?: number;
      amountInr?: number;
    },
  ) {
    return apiFetch<any>(`/superadmin/campaigns/recharge/${encodeURIComponent(orgId)}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async approveCampaignQuotaRequest(id: string) {
    return apiFetch<any>(
      `/superadmin/campaigns/quota-requests/${encodeURIComponent(id)}/approve`,
      { method: "POST" },
    );
  },

  async rejectCampaignQuotaRequest(id: string, reason?: string) {
    return apiFetch<any>(
      `/superadmin/campaigns/quota-requests/${encodeURIComponent(id)}/reject`,
      {
        method: "POST",
        body: JSON.stringify({ reason }),
      },
    );
  },

  // AI Governance
  async getAiGovernance() {
    return callSuperAdminEndpoint(
      "/superadmin/ai-governance",
      "/api/superadmin/ai-governance",
    );
  },

  async getAiDashboard() {
    return apiFetch<any>("/superadmin/ai/dashboard");
  },

  async getAiAccessControl(candidateId?: string) {
    const qs = candidateId ? `?candidateId=${encodeURIComponent(candidateId)}` : "";
    return apiFetch<any>(`/superadmin/ai/access-control${qs}`);
  },

  async topUpAiPool(candidateId: string, credits: number) {
    return apiFetch<any>("/superadmin/ai/topup-pool", {
      method: "POST",
      body: JSON.stringify({ candidateId, credits }),
    });
  },

  async updateKaryakartaAiAccess(
    candidateId: string,
    payload: {
      mode?: "grant_all" | "revoke_all" | "batch";
      updates?: Array<{
        userId: string;
        hasAiSeat?: boolean;
        aiDailyLimit?: number;
      }>;
    },
  ) {
    return apiFetch<any>(
      `/superadmin/ai/access-control/${encodeURIComponent(candidateId)}/karyakartas`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
  },

  async updateAiQuota(id: string, additionalSeats: number) {
    return callSuperAdminEndpoint(
      "/superadmin/ai-governance",
      "/api/superadmin/ai-governance",
      {
        method: "PATCH",
        body: JSON.stringify({ id, additionalSeats }),
      },
    );
  },

  // Subscriptions
  async getSubscriptions() {
    return callSuperAdminEndpoint(
      "/subscriptions/admin/requests",
      "/api/superadmin/subscriptions",
    );
  },

  async getSubscriptionPlans() {
    return apiFetch<any[]>("/subscriptions/plans");
  },

  async createSubscriptionPlan(payload: Record<string, any>) {
    return apiFetch<any>("/subscriptions/plans", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateSubscriptionPlan(id: string, payload: Record<string, any>) {
    return apiFetch<any>(`/subscriptions/plans/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async deleteSubscriptionPlan(id: string) {
    return apiFetch<any>(`/subscriptions/plans/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  async generateLicense(candidateName: string, planName: string, amount: string) {
    if (!IS_DEV_PREVIEW) throw new Error("This operation is unavailable on the live API.");
    const res = await fetch("/api/superadmin/subscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ candidateName, planName, amount }),
    });
    return res.json();
  },

  // Audits
  async getAudits(search?: string, moduleName?: string) {
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (moduleName) query.set("module", moduleName);
    const qs = query.toString() ? `?${query.toString()}` : "";
    return callSuperAdminEndpoint(`/superadmin/audit${qs}`, `/api/superadmin/audit${qs}`);
  },

  async exportAudits(format = "CSV") {
    if (!IS_DEV_PREVIEW) throw new Error("This operation is unavailable on the live API.");
    const res = await fetch("/api/superadmin/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ format }),
    });
    return res.json();
  },

  // Settings
  async getSettings() {
    if (!IS_DEV_PREVIEW) throw new Error("This operation is unavailable on the live API.");
    const res = await fetch("/api/superadmin/settings");
    return res.json();
  },

  async updateSettings(data: any) {
    if (!IS_DEV_PREVIEW) throw new Error("This operation is unavailable on the live API.");
    const res = await fetch("/api/superadmin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  // Platform Settings Vault (Live API)
  async getPlatformSettings() {
    return apiFetch<any>("/platform-settings");
  },

  async updatePlatformSettingsSection(section: string, values: Record<string, unknown>) {
    return apiFetch<any>(`/platform-settings/${encodeURIComponent(section)}`, {
      method: "PUT",
      body: JSON.stringify({ values }),
    });
  },

  async revealPlatformSecret(key: string) {
    return apiFetch<{ key: string; plaintext: string; hasValue: boolean }>(
      "/platform-settings/reveal",
      {
        method: "POST",
        body: JSON.stringify({ key }),
      },
    );
  },

  async rotatePlatformSecret(key: string) {
    return apiFetch<{ key: string; maskedValue: string; rotatedAt: string }>(
      "/platform-settings/rotate",
      {
        method: "POST",
        body: JSON.stringify({ key }),
      },
    );
  },

  async testPlatformConnection(target: string, testEmailTo?: string) {
    return apiFetch<{ target: string; ok: boolean; details: string; checkedAt: string }>(
      "/platform-settings/test-connection",
      {
        method: "POST",
        body: JSON.stringify({ target, testEmailTo }),
      },
    );
  },

  // Notification Control (Strict IN_APP_PUSH + EMAIL Only)
  async createNotificationJob(payload: Record<string, any>) {
    return apiFetch<any>("/notifications-control/jobs", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async getNotificationJobs() {
    return apiFetch<any[]>("/notifications-control/jobs");
  },

  async updateNotificationJob(id: string, payload: Record<string, any>) {
    return apiFetch<any>(`/notifications-control/jobs/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async toggleNotificationJobPause(id: string) {
    return apiFetch<any>(
      `/notifications-control/jobs/${encodeURIComponent(id)}/toggle`,
      { method: "POST" },
    );
  },

  async runNotificationJobNow(id: string) {
    return apiFetch<any>(
      `/notifications-control/jobs/${encodeURIComponent(id)}/run-now`,
      { method: "POST" },
    );
  },

  async duplicateNotificationJob(id: string) {
    return apiFetch<any>(
      `/notifications-control/jobs/${encodeURIComponent(id)}/duplicate`,
      { method: "POST" },
    );
  },

  async deleteNotificationJob(id: string) {
    return apiFetch<any>(`/notifications-control/jobs/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  async getNotificationMatrixSettings() {
    return apiFetch<any>("/notifications-control/settings");
  },

  async updateNotificationMatrixSettings(payload: Record<string, any>) {
    return apiFetch<any>("/notifications-control/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async getNotificationTemplates() {
    return apiFetch<any[]>("/notifications-control/templates");
  },

  async createNotificationTemplate(payload: Record<string, any>) {
    return apiFetch<any>("/notifications-control/templates", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateNotificationTemplate(id: string, payload: Record<string, any>) {
    return apiFetch<any>(
      `/notifications-control/templates/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
  },

  async deleteNotificationTemplate(id: string) {
    return apiFetch<any>(
      `/notifications-control/templates/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  async getNotificationLogs(filters?: {
    notificationType?: string;
    channel?: string;
    role?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const q = new URLSearchParams();
    if (filters?.notificationType && filters.notificationType !== "ALL") {
      q.set("notificationType", filters.notificationType);
    }
    if (filters?.channel && filters.channel !== "ALL") q.set("channel", filters.channel);
    if (filters?.role && filters.role !== "ALL") q.set("role", filters.role);
    if (filters?.status && filters.status !== "ALL") q.set("status", filters.status);
    if (filters?.fromDate) q.set("fromDate", filters.fromDate);
    if (filters?.toDate) q.set("toDate", filters.toDate);
    const qs = q.toString() ? `?${q.toString()}` : "";
    return apiFetch<any[]>(`/notifications-control/logs${qs}`);
  },

  async retryNotificationLog(id: string) {
    return apiFetch<any>(
      `/notifications-control/logs/${encodeURIComponent(id)}/retry`,
      { method: "POST" },
    );
  },
};
