import { z } from "zod";
import { UserRole } from "../enums/roles.enum";

export const LoginDtoSchema = z.object({
  identifier: z
    .string()
    .min(3, "Identifier must be at least 3 characters")
    .max(120, "Identifier cannot exceed 120 characters")
    .describe("Email address or phone number"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128, "Password cannot exceed 128 characters"),
  portalRole: z.nativeEnum(UserRole).optional(),
});

export type LoginDto = z.infer<typeof LoginDtoSchema>;

export const RefreshTokenDtoSchema = z.object({
  refreshToken: z.string().min(10, "Refresh token is required"),
});

export type RefreshTokenDto = z.infer<typeof RefreshTokenDtoSchema>;

export const MobileActivationDtoSchema = z.object({
  activationKey: z
    .string()
    .length(6, "Activation key must be exactly 6 characters")
    .regex(
      /^[A-Z0-9]{6}$/,
      "Activation key must contain only uppercase alphanumeric characters",
    ),
  phone: z
    .string()
    .min(10, "Phone number must be at least 10 digits")
    .max(15, "Phone number cannot exceed 15 digits"),
  deviceUuid: z
    .string()
    .min(10, "Device UUID is required")
    .max(128, "Device UUID cannot exceed 128 characters"),
  deviceModel: z.string().max(100).optional(),
  osVersion: z.string().max(50).optional(),
});

export type MobileActivationDto = z.infer<typeof MobileActivationDtoSchema>;

export const KaryakartaActivationDtoSchema = z.object({
  activationKey: z
    .string()
    .trim()
    .min(4, "Access key must be at least 4 characters")
    .max(12, "Access key cannot exceed 12 characters"),
  keyType: z.enum(["AUTO", "UNIQUE", "REACTIVATION"]).optional().default("AUTO"),
  phone: z
    .string()
    .trim()
    .min(10, "Phone number must be at least 10 digits")
    .max(20, "Phone number cannot exceed 20 characters")
    .optional(),
  deviceUuid: z
    .string()
    .max(128, "Device UUID cannot exceed 128 characters")
    .optional(),
});

export type KaryakartaActivationDto = z.infer<typeof KaryakartaActivationDtoSchema>;

export const RegisterEnquiryDtoSchema = z.object({
  geoNodeId: z.string().trim().min(1).max(36).optional(),
  fullName: z.string().min(2, "Full name must be at least 2 characters").max(150),
  mobile: z.string().min(10, "Mobile number must be at least 10 digits").max(15),
  email: z.string().email("Invalid email address").optional().or(z.literal("")),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
  candidateName: z.string().min(2, "Candidate name must be at least 2 characters").max(150),
  candidateContact: z.string().min(10, "Candidate contact must be at least 10 digits").max(15),
  candidateType: z.string().min(2, "Candidate type is required").max(50),
  partyName: z.string().min(2, "Party / Organization name is required").max(150),
  electionType: z.string().min(2, "Election type is required").max(50),
  state: z.string().min(2, "State is required").max(50),
  district: z.string().min(2, "District is required").max(100),
  constituencyName: z.string().min(2, "Constituency name is required").max(150),
  subDivision: z.string().max(150).optional(),
  boothsCount: z.number().int().nonnegative().optional().default(0),
  electionName: z.string().max(150).optional(),
  electionYear: z.number().int().optional(),
  pollingDate: z.string().optional(),
  requestedServices: z.array(z.string()).optional().default([]),
  notes: z.string().max(1000).optional(),
});

export type RegisterEnquiryDto = z.infer<typeof RegisterEnquiryDtoSchema>;

export const ForgotPasswordDtoSchema = z.object({
  identifier: z.string().min(3, "Email or phone number is required").max(120),
});

export type ForgotPasswordDto = z.infer<typeof ForgotPasswordDtoSchema>;

export const ResetPasswordDtoSchema = z.object({
  identifier: z.string().min(3, "Email or phone number is required").max(120),
  otp: z.string().min(4, "OTP or reset code is required").max(64),
  newPassword: z.string().min(6, "New password must be at least 6 characters").max(128),
});

export type ResetPasswordDto = z.infer<typeof ResetPasswordDtoSchema>;

export const ChangePasswordDtoSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(6, "New password must be at least 6 characters")
    .max(128, "New password cannot exceed 128 characters"),
  confirmPassword: z.string().min(1, "Password confirmation is required"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "New password and confirmation do not match",
  path: ["confirmPassword"],
}).refine((data) => data.currentPassword !== data.newPassword, {
  message: "New password cannot be identical to current password",
  path: ["newPassword"],
});

export type ChangePasswordDto = z.infer<typeof ChangePasswordDtoSchema>;

export const AdminResetPasswordDtoSchema = z.object({
  deliveryChannel: z.enum(["EMAIL", "WHATSAPP", "BOTH"]).default("BOTH"),
  requirePasswordChangeOnLogin: z.boolean().default(true),
});

export type AdminResetPasswordDto = z.infer<typeof AdminResetPasswordDtoSchema>;


