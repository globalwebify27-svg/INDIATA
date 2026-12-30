"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useState, useMemo } from "react";
import {
  Building2,
  Plus,
  Eye,
  Edit2,
  ShieldAlert,
  Sparkles,
  ArrowUpDown,
  RefreshCw,
  Filter,
} from "lucide-react";
import {
  OrganizationRecord,
} from "../../types/superadmin.types";
import { OrganizationStatus, OrganizationPlanType } from "@rajtantra/common-types";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "../ui/table";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { SearchInput } from "../ui/input";
import { Select } from "../ui/select";
import { Pagination } from "../ui/pagination";
import { EmptyState } from "../ui/empty-state";
import { OrganizationDetailsDrawer } from "./organization-details-drawer";
import { OrganizationFormDialog } from "./organization-form-dialog";
import { StatusChangeDialog } from "./status-change-dialog";
import { useToast } from "../../context/toast-context";

export interface OrganizationDirectoryProps {
  organizations: OrganizationRecord[];
  onAddOrganization: (org: OrganizationRecord) => void;
  onEditOrganization: (org: OrganizationRecord) => void;
  onUpdateOrgStatus: (orgId: string, status: OrganizationStatus, reason?: string) => void;
}

type SortField = "name" | "createdAt" | "status" | "workers";

export function OrganizationDirectory({
  organizations,
  onAddOrganization,
  onEditOrganization,
  onUpdateOrgStatus,
}: OrganizationDirectoryProps) {
  const ui = useUiText("superadmin");
  const { toast } = useToast();

  // Search, Filters & Sorting
  const [searchTerm, setSearchTerm] = useState("");
  const delayedSearchTerm = useDebouncedValue(searchTerm, 300);
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortField>("createdAt");
  const [sortAsc, setSortAsc] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  // Simulated Loading State for Testing UI Resilience
  const [isLoading, setIsLoading] = useState(false);

  // Modals & Drawer State
  const [selectedOrg, setSelectedOrg] = useState<OrganizationRecord | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isFormDialogOpen, setIsFormDialogOpen] = useState(false);
  const [orgToEdit, setOrgToEdit] = useState<OrganizationRecord | null>(null);
  const [isStatusDialogOpen, setIsStatusDialogOpen] = useState(false);
  const [orgForStatusChange, setOrgForStatusChange] = useState<OrganizationRecord | null>(null);

  // Trigger simulated loading
  const handleSimulateLoading = () => {
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      toast(ui("Organization directory refreshed successfully."), "info");
    }, 800);
  };

  // KPI Calculations
  const totalOrgs = organizations.length;
  const activeCount = organizations.filter((o) => o.status === OrganizationStatus.ACTIVE).length;
  const pendingCount = organizations.filter((o) => o.status === OrganizationStatus.PENDING).length;
  const blockedCount = organizations.filter((o) => o.status === OrganizationStatus.BLOCKED).length;
  const suspendedOrExpiredCount = organizations.filter(
    (o) =>
      o.status === OrganizationStatus.SUSPENDED ||
      o.status === OrganizationStatus.EXPIRED ||
      o.status === OrganizationStatus.BLOCKED
  ).length;

  // Filtered & Sorted Records
  const filteredOrganizations = useMemo(() => {
    return organizations
      .filter((org) => {
        const query = delayedSearchTerm.toLowerCase();
        const matchesSearch =
          org.name.toLowerCase().includes(query) ||
          org.slug.toLowerCase().includes(query) ||
          org.associatedCandidateName.toLowerCase().includes(query) ||
          org.constituencyName.toLowerCase().includes(query) ||
          org.district.toLowerCase().includes(query);

        const matchesStatus =
          selectedStatus === "ALL" || org.status === selectedStatus;

        const matchesType =
          selectedType === "ALL" || org.organizationType === selectedType;

        return matchesSearch && matchesStatus && matchesType;
      })
      .sort((a, b) => {
        let comp = 0;
        if (sortBy === "name") {
          comp = a.name.localeCompare(b.name);
        } else if (sortBy === "createdAt") {
          comp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        } else if (sortBy === "status") {
          comp = a.status.localeCompare(b.status);
        } else if (sortBy === "workers") {
          comp = a.activeWorkersCount - b.activeWorkersCount;
        }
        return sortAsc ? comp : -comp;
      });
  }, [organizations, delayedSearchTerm, selectedStatus, selectedType, sortBy, sortAsc]);

  // Pagination slice
  const totalRecords = filteredOrganizations.length;
  const totalPages = Math.ceil(totalRecords / pageSize) || 1;
  const paginatedOrganizations = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrganizations.slice(start, start + pageSize);
  }, [filteredOrganizations, currentPage, pageSize]);

  // Handlers
  const handleOpenDetails = (org: OrganizationRecord) => {
    setSelectedOrg(org);
    setIsDrawerOpen(true);
  };

  const handleOpenCreate = () => {
    setOrgToEdit(null);
    setIsFormDialogOpen(true);
  };

  const handleOpenEdit = (org: OrganizationRecord) => {
    setOrgToEdit(org);
    setIsFormDialogOpen(true);
  };

  const handleOpenStatusChange = (org: OrganizationRecord) => {
    setOrgForStatusChange(org);
    setIsStatusDialogOpen(true);
  };

  const handleSaveOrganization = (org: OrganizationRecord) => {
    if (orgToEdit) {
      onEditOrganization(org);
    } else {
      onAddOrganization(org);
    }
  };

  const handleConfirmStatusChange = (orgId: string, newStatus: OrganizationStatus, reason: string) => {
    onUpdateOrgStatus(orgId, newStatus, reason);
    toast(
      ui("Status for organization updated to") + " " + String(newStatus) + String(reason ? `: ${reason}` : "."),
      newStatus === OrganizationStatus.ACTIVE ? "success" : "info"
    );
  };

  const handleResetFilters = () => {
    setSearchTerm("");
    setSelectedStatus("ALL");
    setSelectedType("ALL");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-5">
      {/* 1. KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[#717785] dark:text-[#94A3B8] mb-1">
            <span>{ui("Total Organizations")}</span>
            <Building2 className="w-3.5 h-3.5 text-[#717785] dark:text-[#94A3B8]" />
          </div>
          <div className="text-2xl font-bold text-[#010627] dark:text-[#F5F6F6]">
            {totalOrgs}
          </div>
          <div className="text-[11px] text-[#717785] dark:text-[#94A3B8] mt-1">
            {ui("Registered campaign entities")}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[#12CF94] dark:text-[#01C588] mb-1">
            <span>{ui("Active War Rooms")}</span>
            <div className="w-2 h-2 rounded-full bg-[#12CF94] dark:bg-[#01C588]" />
          </div>
          <div className="text-2xl font-bold text-[#12CF94] dark:text-[#01C588]">
            {activeCount}
          </div>
          <div className="text-[11px] text-[#717785] dark:text-[#94A3B8] mt-1">
            {ui("Live JWT & field voter operations")}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[#FC7C36] dark:text-[#F48637] mb-1">
            <span>{ui("Pending Review")}</span>
            <div className="w-2 h-2 rounded-full bg-[#FC7C36] dark:bg-[#F48637]" />
          </div>
          <div className="text-2xl font-bold text-[#FC7C36] dark:text-[#F48637]">
            {pendingCount}
          </div>
          <div className="text-[11px] text-[#717785] dark:text-[#94A3B8] mt-1">
            {ui("Awaiting onboarding verification")}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[#717785] dark:text-[#94A3B8] mb-1">
            <span>{ui("Suspended / Blocked")}</span>
            <ShieldAlert className="w-3.5 h-3.5 text-[#FC7C36] dark:text-[#F48637]" />
          </div>
          <div className="text-2xl font-bold text-[#010627] dark:text-[#F5F6F6]">
            {suspendedOrExpiredCount}
          </div>
          <div className="text-[11px] text-[#717785] dark:text-[#94A3B8] mt-1">
            {blockedCount > 0 ? `${blockedCount} blocked & ` : ""}{ui("Restricted write access")}
          </div>
        </div>
      </div>

      {/* 2. Filters & Actions Bar */}
      <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex-1 max-w-md">
            <SearchInput
              value={searchTerm}
              onChange={(val) => {
                setSearchTerm(val);
                setCurrentPage(1);
              }}
              placeholder={ui("Search by name, slug, candidate, constituency...")}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleSimulateLoading}
              isLoading={isLoading}
              leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />}
              title={ui("Test UI loading state")}
            >
              {ui("Simulate Loading")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenCreate}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              {ui("Create Organization")}
            </Button>
          </div>
        </div>

        {/* Second Row: Filters & Sort */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#ACB9D1]/30 dark:border-[#0e3554]/50 text-xs">
          <div className="flex items-center gap-1.5 text-[#717785] dark:text-[#94A3B8]">
            <Filter className="w-3.5 h-3.5" />
            <span className="font-medium">{ui("Filters:")}</span>
          </div>

          {/* Status Filter */}
          <div className="w-36">
            <Select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              options={[
                { value: "ALL", label: "All Statuses" },
                { value: OrganizationStatus.ACTIVE, label: "Active" },
                { value: OrganizationStatus.PENDING, label: "Pending" },
                { value: OrganizationStatus.BLOCKED, label: "Blocked" },
                { value: OrganizationStatus.SUSPENDED, label: "Suspended" },
                { value: OrganizationStatus.EXPIRED, label: "Expired" },
              ]}
            />
          </div>

          {/* Type Filter */}
          <div className="w-52">
            <Select
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value);
                setCurrentPage(1);
              }}
              options={[
                { value: "ALL", label: "All Organization Types" },
                { value: "Candidate Campaign War Room", label: "Campaign War Room" },
                { value: "Constituency Party Office", label: "Party Office" },
                { value: "Distributor Partner Entity", label: "Distributor Entity" },
                { value: "Coalition Campaign Hub", label: "Coalition Hub" },
              ]}
            />
          </div>

          {/* Sort By */}
          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-slate-500 text-xs">{ui("Sort:")}</span>
            <div className="w-36">
              <Select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortField)}
                options={[
                  { value: "createdAt", label: "Created Date" },
                  { value: "name", label: "Name (A-Z)" },
                  { value: "status", label: "Status" },
                  { value: "workers", label: "Worker Capacity" },
                ]}
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSortAsc(!sortAsc)}
              className="px-2"
              title={sortAsc ? ui("Ascending order") : ui("Descending order")}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* 3. Table or Loading or Empty State */}
      <div className="rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <RefreshCw className="w-7 h-7 text-[#2087FE] dark:text-[#0D79FD] animate-spin mx-auto" />
            <p className="text-xs text-[#717785] dark:text-[#94A3B8] font-medium">
              {ui("Synchronizing organization directory with INDIATA master registry...")}
            </p>
          </div>
        ) : filteredOrganizations.length === 0 ? (
          <EmptyState
            title={ui("No organizations found")}
            description={ui("No organization records match your current search and filter criteria.")}
            actionLabel="Reset All Filters"
            onAction={handleResetFilters}
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{ui("Organization")}</TableHead>
                  <TableHead>{ui("Jurisdiction & Scope")}</TableHead>
                  <TableHead>{ui("Associated Candidate")}</TableHead>
                  <TableHead>{ui("Plan & AI")}</TableHead>
                  <TableHead>{ui("Worker Quota")}</TableHead>
                  <TableHead>{ui("Status")}</TableHead>
                  <TableHead>{ui("Created")}</TableHead>
                  <TableHead className="text-right">{ui("Actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedOrganizations.map((org) => {
                  const usagePercent = Math.min(
                    Math.round((org.activeWorkersCount / (org.maxWorkersLimit || 1)) * 100),
                    100
                  );

                  return (
                    <TableRow key={org.id}>
                      {/* Name & Slug */}
                      <TableCell>
                        <div className="space-y-0.5">
                          <button
                            onClick={() => handleOpenDetails(org)}
                            className="font-semibold text-[#010627] dark:text-[#F5F6F6] hover:text-[#2087FE] dark:hover:text-[#0D79FD] text-left transition-colors cursor-pointer"
                          >
                            {org.name}
                          </button>
                          <div className="text-[11px] font-mono text-[#717785] dark:text-[#94A3B8]">
                            {org.slug}
                          </div>
                        </div>
                      </TableCell>

                      {/* Type & Constituency */}
                      <TableCell>
                        <div className="space-y-0.5">
                          <span className="text-[#010627] dark:text-[#F5F6F6] font-medium block">
                            {org.constituencyName}
                          </span>
                          <span className="text-[11px] text-[#717785] dark:text-[#94A3B8]">
                            {org.electionType} • {org.district}
                          </span>
                        </div>
                      </TableCell>

                      {/* Associated Candidate & Contact */}
                      <TableCell>
                        <div className="space-y-0.5">
                          <span className="font-medium text-[#010627] dark:text-[#F5F6F6] block">
                            {org.associatedCandidateName}
                          </span>
                          <span className="text-[11px] text-[#717785] dark:text-[#94A3B8]">
                            {org.clientContactName}
                          </span>
                        </div>
                      </TableCell>

                      {/* Plan & AI */}
                      <TableCell>
                        <div className="flex flex-col gap-1 items-start">
                          <span className="text-xs font-medium text-[#010627] dark:text-[#F5F6F6]">
                            {org.planType === OrganizationPlanType.OFFICE_12M
                              ? ui("Annual Office (12M)")
                              : org.planType === OrganizationPlanType.OFFICE_6M
                              ? ui("Office (6M)")
                              : org.planType === OrganizationPlanType.ELECTION_MODULE
                              ? ui("Full Election")
                              : ui("Trial (5D)")}
                          </span>
                          {org.hasAiMode ? (
                            <Badge variant="purple" className="text-[10px] py-0 px-1.5 flex items-center gap-1">
                              <Sparkles className="w-2.5 h-2.5" />
                              {ui("AI (")}{org.aiSeatsLimit} {ui("seats)")}
                            </Badge>
                          ) : (
                            <span className="text-[10px] text-[#717785] dark:text-[#94A3B8]">{ui("No AI Mode")}</span>
                          )}
                        </div>
                      </TableCell>

                      {/* Worker Quota */}
                      <TableCell>
                        <div className="space-y-1 w-28">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-semibold text-[#010627] dark:text-[#F5F6F6]">
                              {org.activeWorkersCount}
                            </span>
                            <span className="text-[#717785] dark:text-[#94A3B8]">/ {org.maxWorkersLimit}</span>
                          </div>
                          <div className="w-full bg-[#E0EDFE] dark:bg-[#011A2D] h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                usagePercent > 90
                                  ? "bg-[#FC7C36] dark:bg-[#F48637]"
                                  : usagePercent > 70
                                  ? "bg-[#FC7C36] dark:bg-[#F48637]"
                                  : "bg-[#2087FE] dark:bg-[#0D79FD]"
                              }`}
                              style={{ width: `${usagePercent}%` }}
                            />
                          </div>
                        </div>
                      </TableCell>

                      {/* Status */}
                      <TableCell>
                        <Badge
                          variant={
                            org.status === OrganizationStatus.ACTIVE
                              ? "success"
                              : org.status === OrganizationStatus.PENDING
                              ? "warning"
                              : org.status === OrganizationStatus.BLOCKED
                              ? "danger"
                              : org.status === OrganizationStatus.SUSPENDED
                              ? "danger"
                              : "neutral"
                          }
                          withDot
                        >
                          {org.status}
                        </Badge>
                      </TableCell>

                      {/* Created Date */}
                      <TableCell className="text-[11px] text-[#717785] dark:text-[#94A3B8]">
                        {org.createdAt}
                      </TableCell>

                      {/* Actions */}
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5 h-auto text-[#717785] hover:text-[#010627] dark:text-[#94A3B8] dark:hover:text-[#F5F6F6]"
                            onClick={() => handleOpenDetails(org)}
                            title={ui("View full organization details")}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5 h-auto text-[#717785] hover:text-[#010627] dark:text-[#94A3B8] dark:hover:text-[#F5F6F6]"
                            onClick={() => handleOpenEdit(org)}
                            title={ui("Edit organization")}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5 h-auto text-[#717785] hover:text-[#FC7C36] dark:text-[#94A3B8] dark:hover:text-[#F48637]"
                            onClick={() => handleOpenStatusChange(org)}
                            title={ui("Change status")}
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {/* Pagination Controls */}
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalRecords={totalRecords}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
            />
          </>
        )}
      </div>

      {/* Details Slide-Over Drawer */}
      <OrganizationDetailsDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        organization={selectedOrg}
        onEdit={(org) => {
          setIsDrawerOpen(false);
          handleOpenEdit(org);
        }}
        onChangeStatus={(org) => {
          setIsDrawerOpen(false);
          handleOpenStatusChange(org);
        }}
      />

      {/* Create / Edit Form Modal */}
      <OrganizationFormDialog
        isOpen={isFormDialogOpen}
        onClose={() => setIsFormDialogOpen(false)}
        organizationToEdit={orgToEdit}
        onSave={handleSaveOrganization}
      />

      {/* Status Change Confirmation Dialog */}
      <StatusChangeDialog
        isOpen={isStatusDialogOpen}
        onClose={() => setIsStatusDialogOpen(false)}
        organization={orgForStatusChange}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  );
}
