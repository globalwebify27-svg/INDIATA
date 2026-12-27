"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useRouter, usePathname } from "next/navigation";
import { DistributorStatus, UserRole } from "@rajtantra/common-types";
import { useAuth } from "@/context/auth-context";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { apiFetch } from "@/lib/api-client";
import { DistributorRecord, MOCK_DISTRIBUTORS } from "../data/mock-distributor-data";

interface AuthContextType {
  distributor: DistributorRecord | null;
  isAuthenticated: boolean;
  status: DistributorStatus;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  register: (data: {
    companyName: string;
    contactName: string;
    phone: string;
    email: string;
    location: string;
    password: string;
  }) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  setMockAccount: (status: DistributorStatus) => void;
}

const DistributorAuthContext = createContext<AuthContextType | undefined>(undefined);

export function DistributorAuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, login: loginLive, logout: logoutLive } = useAuth();

  const [distributor, setDistributor] = useState<DistributorRecord | null>(IS_DEV_PREVIEW ? MOCK_DISTRIBUTORS[0] ?? null : null);
  const [profileLoading, setProfileLoading] = useState(!IS_DEV_PREVIEW);
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    if (IS_DEV_PREVIEW || isLoading) return;
    if (user?.role !== UserRole.DISTRIBUTOR) {
      setDistributor(null);
      setProfileLoading(false);
      return;
    }
    const controller = new AbortController();
    setProfileLoading(true);
    setProfileError("");
    apiFetch<any>("/distributor/profile", { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        const displayName =
          data.displayName ||
          (data.onboardingType === "SELF_REGISTERED"
            ? data.contactName
            : data.companyName || data.contactName);
        setDistributor({
          ...data,
          companyName: data.companyName || data.contactName,
          name: displayName,
          contactPerson: data.contactName,
          territory: data.cityTaluka || data.district || "",
          location: [data.cityTaluka, data.district, data.state].filter(Boolean).join(", "),
          totalCandidates: 0,
          activeCandidates: 0,
          registrationDate: data.createdAt || "",
        });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setProfileError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setProfileLoading(false);
      });
    return () => controller.abort();
  }, [isLoading, user?.id, user?.role]);

  const status = distributor?.status ?? DistributorStatus.ACTIVE;
  const isAuthenticated = !!distributor;

  const PUBLIC_OR_STATUS_ROUTES = [
    "/login",
    "/distributor/login",
    "/distributor/register",
    "/distributor/pending-approval",
    "/distributor/reupload",
    "/distributor/blocked",
  ];

  // Protect and route based on status under /distributor
  useEffect(() => {
    if (!pathname.startsWith("/distributor")) return;
    if (!IS_DEV_PREVIEW && (isLoading || profileLoading || profileError)) return;

    if (!distributor) {
      if (!PUBLIC_OR_STATUS_ROUTES.includes(pathname)) {
        router.push("/distributor/login");
      }
      return;
    }

    if (
      distributor.status === DistributorStatus.PENDING ||
      distributor.status === DistributorStatus.PENDING_VERIFICATION ||
      distributor.status === DistributorStatus.UNDER_REVIEW
    ) {
      if (pathname !== "/distributor/pending-approval") {
        router.push("/distributor/pending-approval");
      }
    } else if (distributor.status === DistributorStatus.MORE_INFO_REQUIRED) {
      if (pathname !== "/distributor/reupload") {
        router.push("/distributor/reupload");
      }
    } else if (
      distributor.status === DistributorStatus.SUSPENDED ||
      distributor.status === DistributorStatus.REJECTED ||
      distributor.status === DistributorStatus.BLOCKED ||
      distributor.status === DistributorStatus.INACTIVE
    ) {
      if (pathname !== "/distributor/blocked") {
        router.push("/distributor/blocked");
      }
    } else if (
      distributor.status === DistributorStatus.ACTIVE ||
      distributor.status === DistributorStatus.APPROVED_ACTIVE
    ) {
      if (
        pathname === "/distributor" ||
        pathname === "/login" ||
        pathname === "/distributor/login" ||
        pathname === "/distributor/pending-approval" ||
        pathname === "/distributor/reupload" ||
        pathname === "/distributor/blocked"
      ) {
        router.push("/distributor/dashboard");
      }
    }
  }, [distributor, isLoading, pathname, profileError, profileLoading, router]);

  const login = async (email: string, password: string) => {
    if (!IS_DEV_PREVIEW) {
      try {
        const session = await loginLive(email, password);
        if (session.user.role !== UserRole.DISTRIBUTOR) throw new Error("This account is not a distributor.");
        return { success: true };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : "Unable to sign in." };
      }
    }
    const matched = MOCK_DISTRIBUTORS.find((d) => d.email.toLowerCase() === email.toLowerCase());
    if (matched) {
      setDistributor(matched);
      if (matched.status === DistributorStatus.PENDING) {
        router.push("/distributor/pending-approval");
      } else if (
        matched.status === DistributorStatus.SUSPENDED ||
        matched.status === DistributorStatus.REJECTED
      ) {
        router.push("/distributor/blocked");
      } else {
        router.push("/distributor/dashboard");
      }
      return { success: true };
    }

    // Default fallback to active distributor DIS-101 if email matches distributor
    if (email.includes("distributor") || email.includes("mahamedia")) {
      setDistributor(MOCK_DISTRIBUTORS[0] ?? null);
      router.push("/distributor/dashboard");
      return { success: true };
    }

    return { success: false, error: "Invalid distributor credentials. Please verify your registered email and password." };
  };

  const register = async (data: {
    companyName: string;
    contactName: string;
    phone: string;
    email: string;
    location: string;
    password: string;
  }) => {
    if (!IS_DEV_PREVIEW) return { success: false, error: "Online distributor registration is unavailable. Contact the platform administrator." };
    const newRecord: DistributorRecord = {
      id: `DIS-${Math.floor(100 + Math.random() * 900)}`,
      distributorCode: `DIS-${Math.floor(100 + Math.random() * 900)}`,
      companyName: data.companyName,
      name: data.companyName,
      contactName: data.contactName,
      contactPerson: data.contactName,
      email: data.email,
      phone: data.phone,
      location: data.location,
      territory: data.location,
      status: DistributorStatus.PENDING,
      commissionRatePct: 15.0,
      totalCandidates: 0,
      activeCandidates: 0,
      registrationDate: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      createdAt: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    };

    setDistributor(newRecord);
    router.push("/distributor/pending-approval");
    return { success: true };
  };

  const logout = () => {
    if (!IS_DEV_PREVIEW) {
      void logoutLive();
      return;
    }
    setDistributor(null);
    if (typeof window !== "undefined") {
      window.location.replace("/login");
    }
  };

  const setMockAccount = (mockStatus: DistributorStatus) => {
    if (!IS_DEV_PREVIEW) return;
    const matched = MOCK_DISTRIBUTORS.find((d) => d.status === mockStatus);
    if (matched) {
      setDistributor(matched);
      if (mockStatus === DistributorStatus.PENDING) {
        router.push("/distributor/pending-approval");
      } else if (
        mockStatus === DistributorStatus.SUSPENDED ||
        mockStatus === DistributorStatus.REJECTED
      ) {
        router.push("/distributor/blocked");
      } else {
        router.push("/distributor/dashboard");
      }
    }
  };

  return (
    <DistributorAuthContext.Provider
      value={{
        distributor,
        isAuthenticated,
        status,
        login,
        register,
        logout,
        setMockAccount,
      }}
    >
      {children}
    </DistributorAuthContext.Provider>
  );
}

export function useDistributorAuth() {
  const context = useContext(DistributorAuthContext);
  if (!context) {
    throw new Error("useDistributorAuth must be used within a DistributorAuthProvider");
  }
  return context;
}
