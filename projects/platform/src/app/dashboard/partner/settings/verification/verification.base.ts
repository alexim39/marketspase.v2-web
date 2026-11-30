import { DestroyRef, Directive, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { OnboardingService } from '../../../../core/onboarding/onboarding.service';
import { ApiError, userError } from '../../../../core/http/api-error';
import {
  IdType,
  KycSubmission,
  OnboardingStatus,
  OnboardingPartner,
} from '../../../../core/onboarding/onboarding.models';

export type VerificationStepState = 'done' | 'current' | 'todo' | 'error';
export type VerificationTone = 'verified' | 'pending' | 'rejected' | 'empty';

export interface VerificationStep {
  key: string;
  label: string;
  caption: string;
  state: VerificationStepState;
}

/**
 * Shared identity-verification state for the desktop and native mobile views.
 *
 * The backend remains the authority: we surface its KYC status, review note
 * and identity summary, and use the same submit endpoint for a resubmission.
 */
@Directive()
export abstract class VerificationBase implements OnInit {
  private readonly onboarding = inject(OnboardingService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly status = signal<OnboardingStatus | null>(null);

  protected readonly partner = computed<OnboardingPartner | null>(() => this.status()?.partner ?? null);
  protected readonly kyc = computed<KycSubmission | null>(() => this.status()?.kyc ?? null);
  protected readonly kycStatus = computed(() =>
    this.status()?.partner.kycStatus ?? this.status()?.kyc?.status ?? 'not_started');
  protected readonly tone = computed<VerificationTone>(() => {
    switch (this.kycStatus()) {
      case 'verified': return 'verified';
      case 'pending': return 'pending';
      case 'rejected': return 'rejected';
      default: return 'empty';
    }
  });
  protected readonly isVerified = computed(() => this.kycStatus() === 'verified');
  protected readonly isPending = computed(() => this.kycStatus() === 'pending');
  protected readonly isRejected = computed(() => this.kycStatus() === 'rejected');
  protected readonly isNotStarted = computed(() => this.kycStatus() === 'not_started');
  protected readonly canResubmit = computed(() => this.isRejected() || this.isNotStarted());
  protected readonly isMember = computed(() => this.partner()?.accountState === 'member');
  protected readonly emailVerified = computed(() => this.partner()?.emailVerified === true);
  protected readonly reviewNote = computed(() => this.kyc()?.reviewNote ?? null);

  protected readonly progressPercent = computed(() => {
    switch (this.kycStatus()) {
      case 'verified': return 100;
      case 'pending': return 66;
      case 'rejected': return 35;
      default: return 25;
    }
  });

  protected readonly steps = computed<VerificationStep[]>(() => {
    const status = this.kycStatus();
    const hasKyc = !!this.kyc();
    const verified = status === 'verified';
    const pending = status === 'pending';
    const rejected = status === 'rejected';
    return [
      {
        key: 'account',
        label: 'Account created',
        caption: 'Your MarketSpase account is active and secure.',
        state: 'done',
      },
      {
        key: 'identity',
        label: 'Identity details',
        caption: hasKyc
          ? 'Date of birth, ID reference and address recorded.'
          : 'Add the details needed for the age and identity check.',
        state: hasKyc ? 'done' : rejected ? 'error' : 'current',
      },
      {
        key: 'review',
        label: 'Compliance review',
        caption: verified
          ? 'Review complete — no action needed.'
          : pending
            ? 'Our compliance team is reviewing your details.'
            : rejected
              ? 'Review needs your attention. Read the note below.'
              : 'Starts after you submit your identity details.',
        state: verified ? 'done' : pending ? 'current' : rejected ? 'error' : 'todo',
      },
      {
        key: 'verified',
        label: 'Verified account',
        caption: verified
          ? 'Payouts and high-trust actions are unlocked.'
          : 'Unlocks after a successful review.',
        state: verified ? 'done' : 'todo',
      },
    ];
  });

  protected readonly completedSteps = computed(() => this.steps().filter((step) => step.state === 'done').length);
  protected readonly activeStepIndex = computed(() => {
    const steps = this.steps();
    const index = steps.findIndex((step) => step.state === 'current' || step.state === 'error');
    return index >= 0 ? index : steps.length - 1;
  });

  protected readonly nextStepLabel = computed(() => {
    switch (this.kycStatus()) {
      case 'verified': return 'All checks complete';
      case 'pending': return 'Wait for the compliance review';
      case 'rejected': return 'Review the note and resubmit';
      default: return 'Complete your identity check';
    }
  });

  ngOnInit(): void {
    this.refresh();
  }

  protected statusLabel(): string {
    switch (this.kycStatus()) {
      case 'verified': return 'Identity verified';
      case 'pending': return 'Under review';
      case 'rejected': return 'Verification rejected';
      default: return 'Not started';
    }
  }

  protected statusCopy(): string {
    switch (this.kycStatus()) {
      case 'verified': return 'Your identity check is complete. Nothing else is needed right now.';
      case 'pending': return 'Your identity check is waiting for review. You do not need to resubmit.';
      case 'rejected': return 'Your identity check was rejected. Read the review note and resubmit when ready.';
      default: return 'Complete the identity step to unlock activation and keep your account compliant.';
    }
  }

  protected statusIcon(): string {
    switch (this.kycStatus()) {
      case 'verified': return 'verified_user';
      case 'pending': return 'hourglass_top';
      case 'rejected': return 'gpp_bad';
      default: return 'fingerprint';
    }
  }

  protected statusShortLabel(): string {
    switch (this.kycStatus()) {
      case 'verified': return 'Verified';
      case 'pending': return 'In review';
      case 'rejected': return 'Action needed';
      default: return 'Not started';
    }
  }

  protected idTypeLabel(type?: IdType | string | null): string {
    switch (type) {
      case 'nin': return 'NIN';
      case 'drivers_license': return "Driver's licence";
      case 'passport': return 'Passport';
      case 'voters_card': return "Voter's card";
      default: return 'Government ID';
    }
  }

  protected accountStateLabel(): string {
    return this.partner()?.accountState === 'partner' ? 'Active partner' : 'Member';
  }

  protected age(dateOfBirth?: string | null): number | null {
    if (!dateOfBirth) return null;
    const dob = new Date(dateOfBirth);
    if (Number.isNaN(dob.getTime())) return null;
    const now = new Date();
    let years = now.getFullYear() - dob.getFullYear();
    const month = now.getMonth() - dob.getMonth();
    if (month < 0 || (month === 0 && now.getDate() < dob.getDate())) years -= 1;
    return years >= 0 ? years : null;
  }

  protected addressLine(k: KycSubmission): string {
    return [k.address, k.city, k.state, k.country].filter(Boolean).join(', ');
  }

  protected refresh(): void {
    this.loading.set(true);
    this.error.set(null);
    this.onboarding
      .status()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (res) => this.status.set(res.data ?? null),
        error: (err: ApiError) => this.error.set(userError(err)),
      });
  }

  protected resubmit(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.onboarding
      .submitKyc({})
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (res) => {
          this.status.update((current) => current ? {
            ...current,
            kyc: res.data,
            partner: { ...current.partner, kycStatus: res.data.status },
          } : current);
          this.notice.set('Identity check completed.');
        },
        error: (err: ApiError) => this.error.set(userError(err)),
      });
  }
}
