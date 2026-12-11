/**
 * Contracts for the backend `identity-access` slice (`/v1/auth/*`).
 * `AuthUser` mirrors `toSafePartner` — it NEVER contains password or tokens.
 */

export interface SigninRequest {
  email: string;
  password: string;
}

export interface SignupRequest {
  name: string;
  surname: string;
  email: string;
  phone: string;
  password: string;
  tnc: boolean;
  /** Acquisition attribution from /join?campaign=... */
  campaign?: string;
  /** Partner referral from /join?ref=username */
  ref?: string;
  /** Converted pipeline lead from /join?ref=username&lead=prospectId */
  lead?: string;
}

/** Canonical roles — legacy G8 accounts read as Leader. */
export type UserRole = 'user' | 'leader' | 'admin';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  surname: string;
  email: string;
  phone?: string;
  role?: UserRole | string;
  permissions?: string[];
  profileImage?: string | null;
  emailVerified?: boolean;
  accountState?: 'member' | 'partner';
  kycStatus?: 'not_started' | 'pending' | 'verified' | 'rejected';
  storeSlug?: string | null;
  capabilities?: {
    accountState?: 'member' | 'partner';
    kycStatus?: string;
    activated?: boolean;
    kycVerified?: boolean;
    suspended?: boolean;
    canActivate?: boolean;
    canTrade?: boolean;
    canFundCampaign?: boolean;
    canOpenStore?: boolean;
    canBuyResale?: boolean;
    canSupplyProducts?: boolean;
    canReceiveCommissions?: boolean;
    canWithdraw?: boolean;
    canTransferOut?: boolean;
    canUsePartnerWorkspace?: boolean;
  };
  commissionRank?: 'Partner' | 'Builder' | 'Leader' | 'Ambassador';
  activatedAt?: string | null;
  [key: string]: unknown;
}

/** Backend envelope: `{ message, success, data?, ticket?/userObject? }`. */
export interface ApiEnvelope<T = unknown> {
  message: string;
  success: boolean;
  data?: T;
  code?: string;
}

export interface SigninResponse extends ApiEnvelope<{
  user: AuthUser;
  token?: string;
  /**
   * Body fallback for the rotating refresh token. Primary transport is the
   * httpOnly cookie; browsers that block cross-site cookies replay this on
   * `/v1/auth/refresh`. Always clear it on sign-out.
   */
  refreshToken?: string | null;
}> {
  message: string;
  success: boolean;
}

export interface SignupResponse extends ApiEnvelope<AuthUser> {
  userObject?: AuthUser;
  verificationSent?: boolean;
}

export interface MeResponse extends ApiEnvelope<AuthUser> {
  data: AuthUser;
}

/** Self-service erasure scheduling (`POST /v1/auth/me/erasure`). */
export interface ErasureSchedule {
  requestedAt: string;
  scheduledFor: string;
  email: string | null;
  name: string;
}

export interface ErasureScheduleResponse extends ApiEnvelope<ErasureSchedule> {
  data: ErasureSchedule;
}
