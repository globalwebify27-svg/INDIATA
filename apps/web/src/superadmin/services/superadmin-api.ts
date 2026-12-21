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

  async getCandidateRequests() {
    return callSuperAdminEndpoint(
      "/superadmin/candidates/requests",
      "/api/superadmin/candidates/requests",
    );
  },

  async handleCandidateRequest(id: string, action: "approve" | "decline") {
    return callSuperAdminEndpoint(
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

  // AI Governance
  async getAiGovernance() {
    return callSuperAdminEndpoint(
      "/superadmin/ai-governance",
      "/api/superadmin/ai-governance",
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
};
