"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { Dialog } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select } from "../ui/select";
import { Switch } from "../ui/switch";
import {
  OrganizationRecord,
  OrganizationType,
  ElectionType,
} from "../../types/superadmin.types";
import {
  OrganizationPlanType,
  OrganizationStatus,
} from "@rajtantra/common-types";

export interface OrganizationFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  organizationToEdit?: OrganizationRecord | null;
  onSave: (org: OrganizationRecord) => void;
}

const ORG_TYPES: { value: OrganizationType; label: string }[] = [
  { value: "Candidate Campaign War Room", label: "Candidate Campaign War Room" },
  { value: "Constituency Party Office", label: "Constituency Party Office" },
  { value: "Distributor Partner Entity", label: "Distributor Partner Entity" },
  { value: "Coalition Campaign Hub", label: "Coalition Campaign Hub" },
];

const ELECTION_TYPES: { value: ElectionType; label: string }[] = [
  { value: "Vidhan Sabha", label: "Vidhan Sabha (Legislative Assembly)" },
  { value: "Lok Sabha", label: "Lok Sabha (Parliamentary)" },
  { value: "Municipal Corporation", label: "Municipal Corporation (PMC/BMC)" },
  { value: "Zilla Parishad", label: "Zilla Parishad" },
  { value: "Nagar Parishad", label: "Nagar Parishad" },
  { value: "Gram Panchayat", label: "Gram Panchayat" },
];

const PLAN_TYPES: { value: OrganizationPlanType; label: string }[] = [
  { value: OrganizationPlanType.TRIAL_5D, label: "Trial (5-Day Active Trial)" },
  { value: OrganizationPlanType.OFFICE_6M, label: "Office 6 Months" },
  { value: OrganizationPlanType.OFFICE_12M, label: "Office 12 Months (Annual)" },
  { value: OrganizationPlanType.ELECTION_MODULE, label: "Full Election Module" },
];

const MAHARASHTRA_DISTRICTS = [
  "Pune",
  "Satara",
  "Sangli",
  "Kolhapur",
  "Solapur",
  "Mumbai City",
  "Mumbai Suburban",
  "Thane",
  "Nashik",
  "Aurangabad (Chhatrapati Sambhajinagar)",
  "Jalna",
  "Nagpur",
  "Amravati",
  "Nanded",
];

export function OrganizationFormDialog({
  isOpen,
  onClose,
  organizationToEdit,
  onSave,
}: OrganizationFormDialogProps) {
  const ui = useUiText("superadmin");
  const isEditing = Boolean(organizationToEdit);
  const isWhatsAppLocked = Boolean(
    organizationToEdit &&
      Boolean(organizationToEdit.clientPhone?.trim()) &&
      organizationToEdit.isWhatsAppBound !== false
  );

  // Form State
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [orgType, setOrgType] = useState<OrganizationType>("Candidate Campaign War Room");
  const [associatedCandidateName, setAssociatedCandidateName] = useState("");
  const [clientContactName, setClientContactName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [state, setState] = useState("Maharashtra");
  const [district, setDistrict] = useState("Pune");
  const [constituencyName, setConstituencyName] = useState("");
  const [electionType, setElectionType] = useState<ElectionType>("Vidhan Sabha");
  const [planType, setPlanType] = useState<OrganizationPlanType>(OrganizationPlanType.OFFICE_12M);
  const [hasAiMode, setHasAiMode] = useState(false);
  const [aiSeatsLimit, setAiSeatsLimit] = useState(5);
  const [maxWorkersLimit, setMaxWorkersLimit] = useState(50);
  const [pollingDate, setPollingDate] = useState("");
  const [distributorName, setDistributorName] = useState("");

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset or initialize values
  useEffect(() => {
    if (organizationToEdit) {
      setName(organizationToEdit.name);
      setSlug(organizationToEdit.slug);
      setSlugTouched(true);
      setOrgType(organizationToEdit.organizationType);
      setAssociatedCandidateName(organizationToEdit.associatedCandidateName);
      setClientContactName(organizationToEdit.clientContactName);
      setClientPhone(organizationToEdit.clientPhone);
      setClientEmail(organizationToEdit.clientEmail);
      setState(organizationToEdit.state);
      setDistrict(organizationToEdit.district);
      setConstituencyName(organizationToEdit.constituencyName);
      setElectionType(organizationToEdit.electionType);
      setPlanType(organizationToEdit.planType);
      setHasAiMode(organizationToEdit.hasAiMode);
      setAiSeatsLimit(organizationToEdit.aiSeatsLimit || 0);
      setMaxWorkersLimit(organizationToEdit.maxWorkersLimit);
      setPollingDate(organizationToEdit.pollingDate || "");
      setDistributorName(organizationToEdit.distributorName || "");
    } else {
      setName("");
      setSlug("");
      setSlugTouched(false);
      setOrgType("Candidate Campaign War Room");
      setAssociatedCandidateName("");
      setClientContactName("");
      setClientPhone("");
      setClientEmail("");
      setState("Maharashtra");
      setDistrict("Pune");
      setConstituencyName("");
      setElectionType("Vidhan Sabha");
      setPlanType(OrganizationPlanType.OFFICE_12M);
      setHasAiMode(false);
      setAiSeatsLimit(5);
      setMaxWorkersLimit(50);
      setPollingDate("");
      setDistributorName("");
    }
    setErrors({});
  }, [organizationToEdit, isOpen]);

  // Auto slug generation if not touched
  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugTouched) {
      const generated = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "");
      setSlug(generated);
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!name.trim() || name.trim().length < 3) {
      newErrors.name = "Organization name must be at least 3 characters.";
    }

    if (!slug.trim()) {
      newErrors.slug = "Slug is required.";
    } else if (!/^[a-z0-9-]+$/.test(slug)) {
      newErrors.slug = "Slug may only contain lowercase letters, numbers, and hyphens.";
    }

    if (!associatedCandidateName.trim()) {
      newErrors.associatedCandidateName = "Associated candidate name is required.";
    }

    if (!clientContactName.trim()) {
      newErrors.clientContactName = "Primary contact name is required.";
    }

    if (!isWhatsAppLocked) {
      if (!clientPhone.trim()) {
        newErrors.clientPhone = "Phone number is required.";
      } else if (!/^\+?[0-9\s-]{10,15}$/.test(clientPhone.trim())) {
        newErrors.clientPhone = "Enter a valid 10-digit phone number.";
      }
    }

    if (!clientEmail.trim()) {
      newErrors.clientEmail = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim())) {
      newErrors.clientEmail = "Enter a valid email address.";
    }

    if (!constituencyName.trim()) {
      newErrors.constituencyName = "Constituency name is required.";
    }

    if (hasAiMode && aiSeatsLimit < 1) {
      newErrors.aiSeatsLimit = "AI mode requires at least 1 seat limit.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    setTimeout(() => {
      const savedOrg: OrganizationRecord = {
        id: organizationToEdit ? organizationToEdit.id : `ORG-${Math.floor(1000 + Math.random() * 9000)}`,
        name: name.trim(),
        slug: slug.trim(),
        organizationType: orgType,
        associatedCandidateName: associatedCandidateName.trim(),
        associatedCandidateId: organizationToEdit?.associatedCandidateId,
        clientContactName: clientContactName.trim(),
        clientEmail: clientEmail.trim().toLowerCase(),
        clientPhone: clientPhone.trim(),
        isWhatsAppBound: organizationToEdit ? (organizationToEdit.isWhatsAppBound ?? true) : true,
        whatsAppApiStatus: organizationToEdit?.whatsAppApiStatus ?? "INTEGRATED",
        state: state.trim(),
        district: district.trim(),
        constituencyName: constituencyName.trim(),
        electionType,
        status: organizationToEdit ? organizationToEdit.status : OrganizationStatus.ACTIVE,
        planType,
        hasAiMode,
        aiSeatsLimit: hasAiMode ? Number(aiSeatsLimit) : 0,
        pollingDate: pollingDate ? pollingDate : undefined,
        distributorName: distributorName.trim() ? distributorName.trim() : undefined,
        activeWorkersCount: organizationToEdit ? organizationToEdit.activeWorkersCount : 0,
        maxWorkersLimit: Number(maxWorkersLimit) || 50,
        createdAt: organizationToEdit ? organizationToEdit.createdAt : new Date().toISOString().split("T")[0]!,
        updatedAt: new Date().toISOString().split("T")[0]!,
      };

      onSave(savedOrg);
      setIsSubmitting(false);
      onClose();
    }, 300);
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? ui("Edit Organization") : ui("Create New Organization")}
      description={
        isEditing
          ? ui("Update details, quota capacity, and administrative properties.")
          : ui("Provision a new campaign tenant, assign candidate link, and configure quotas.")
      }
      maxWidth="xl"
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            {ui("Cancel")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            isLoading={isSubmitting}
          >
            {isEditing ? ui("Save Changes") : ui("Create Organization")}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[68vh] overflow-y-auto pr-1">
        {/* Section 1: Entity Identity */}
        <div className="space-y-3 pb-3 border-b border-slate-200 dark:border-[#0e3554]">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
            {ui("1. Identity & Classification")}
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={ui("Organization Name")}
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder={ui("e.g., Patil Campaign Office - Pune")}
              error={errors.name}
            />
            <div>
              <Input
                label={ui("URL Slug (Tenant Key)")}
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder={ui("patil-campaign-pune")}
                error={errors.slug}
                helperText={ui("Unique identifier used for subdomains and API routing.")}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label={ui("Organization Type")}
              value={orgType}
              onChange={(e) => setOrgType(e.target.value as OrganizationType)}
              options={ORG_TYPES}
            />
            <Input
              label={ui("Associated Candidate")}
              required
              value={associatedCandidateName}
              onChange={(e) => setAssociatedCandidateName(e.target.value)}
              placeholder={ui("e.g., Rameshwar Patil")}
              error={errors.associatedCandidateName}
            />
          </div>
        </div>

        {/* Section 2: Contact Information & WhatsApp Integration */}
        <div className="space-y-3 pb-3 border-b border-slate-200 dark:border-[#0e3554]">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              {ui("2. Client Contact Details & WhatsApp Integration")}
            </h4>
            {isWhatsAppLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <Lock className="w-3 h-3" /> {ui("Immutable WhatsApp Integration")}
              </span>
            )}
          </div>

          {isWhatsAppLocked && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-50/70 dark:bg-[#072439] border border-blue-200 dark:border-[#0e3554] text-xs text-slate-600 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-[#2087FE] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold text-slate-900 dark:text-white">{ui("Permanent WhatsApp Binding Active")}</span>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  {ui("Once an organization is provisioned and linked to an account package / WhatsApp API for automated broadcasts, the contact phone cannot be altered or reassigned.")}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={ui("Primary Contact Person")}
              required
              value={clientContactName}
              onChange={(e) => setClientContactName(e.target.value)}
              placeholder={ui("Full name")}
              error={errors.clientContactName}
            />
            <div>
              <Input
                label={ui("Contact Phone / WhatsApp")}
                required
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="+91 98220 00000"
                error={errors.clientPhone}
                disabled={isWhatsAppLocked}
                helperText={
                  isWhatsAppLocked
                    ? "Locked: Bound to automated WhatsApp delivery gateway."
                    : undefined
                }
              />
            </div>
            <Input
              label={ui("Contact Email")}
              type="email"
              required
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder={ui("contact@campaign.in")}
              error={errors.clientEmail}
            />
          </div>
        </div>

        {/* Section 3: Electoral Jurisdiction */}
        <div className="space-y-3 pb-3 border-b border-slate-200 dark:border-[#0e3554]">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
            {ui("3. Electoral Jurisdiction")}
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label={ui("Election Type")}
              value={electionType}
              onChange={(e) => setElectionType(e.target.value as ElectionType)}
              options={ELECTION_TYPES}
            />
            <Input
              label={ui("Constituency Name")}
              required
              value={constituencyName}
              onChange={(e) => setConstituencyName(e.target.value)}
              placeholder={ui("e.g., Pune Cantonment (AC-214)")}
              error={errors.constituencyName}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={ui("State")}
              value={state}
              onChange={(e) => setState(e.target.value)}
              placeholder={ui("Maharashtra")}
            />
            <Select
              label={ui("District")}
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              options={MAHARASHTRA_DISTRICTS.map((d) => ({ value: d, label: d }))}
            />
            <Input
              label={ui("Scheduled Polling Date")}
              type="date"
              value={pollingDate}
              onChange={(e) => setPollingDate(e.target.value)}
            />
          </div>
        </div>

        {/* Section 4: Commercial Plan & Quotas */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
            {ui("4. Subscription & System Quotas")}
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label={ui("Subscription Plan")}
              value={planType}
              onChange={(e) => setPlanType(e.target.value as OrganizationPlanType)}
              options={PLAN_TYPES}
            />
            <Input
              label={ui("Maximum Worker Seats")}
              type="number"
              min={5}
              max={500}
              value={maxWorkersLimit}
              onChange={(e) => setMaxWorkersLimit(Number(e.target.value))}
              helperText={ui("Field volunteer & booth manager accounts allowed.")}
            />
          </div>

          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#0e3554] bg-slate-50/50 dark:bg-[#072439]/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-[#F5F6F6]">
                {ui("INDIATA AI Intelligence Mode")}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {ui("Enables LLM-assisted booth sentiment synthesis, speech drafting, and voter query triage.")}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                checked={hasAiMode}
                onChange={setHasAiMode}
              />
              {hasAiMode && (
                <div className="w-24">
                  <Input
                    label={ui("AI Seats")}
                    type="number"
                    min={1}
                    max={50}
                    value={aiSeatsLimit}
                    onChange={(e) => setAiSeatsLimit(Number(e.target.value))}
                    error={errors.aiSeatsLimit}
                  />
                </div>
              )}
            </div>
          </div>

          <Input
            label={ui("Distributor Partner (Optional)")}
            value={distributorName}
            onChange={(e) => setDistributorName(e.target.value)}
            placeholder={ui("e.g., MahaMedia Political Solutions")}
            helperText={ui("Leave empty if this organization is managed directly by Super Admin.")}
          />
        </div>
      </form>
    </Dialog>
  );
}
