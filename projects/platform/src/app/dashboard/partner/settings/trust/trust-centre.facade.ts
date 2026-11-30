import { computed, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of } from 'rxjs';
import { filter, take } from 'rxjs/operators';
import { PartnerInterface, PartnerService } from '../../../../_common/services/partner.service';
import { OnboardingService } from '../../../../core/onboarding/onboarding.service';
import { OnboardingStatus } from '../../../../core/onboarding/onboarding.models';
import { CompensationService } from '../../../../core/compensation/compensation.service';
import { MyCompensation } from '../../../../core/compensation/compensation.models';
import { WalletService } from '../../../../core/wallet/wallet.service';
import { WalletTransaction } from '../../../../core/wallet/wallet.models';
import { StoreService } from '../../../../core/store/store.service';
import { StoreEarnings } from '../../../../core/store/store.models';
import { ApiError, userError } from '../../../../core/http/api-error';
import { FeatureEventsService } from '../../../../core/analytics/feature-events.service';

export type ComplianceTone = 'ok' | 'pending' | 'action';

export interface ComplianceItem {
  key: string;
  title: string;
  detail: string;
  label: string;
  tone: ComplianceTone;
  icon: string;
  link: string;
  action: string;
}

/**
 * Shared state for the desktop and mobile compliance centre. Owns the
 * existing reads, compliance checklist, records count and data export so
 * both layouts stay in lockstep without duplicating API logic.
 */
@Injectable()
export class TrustCentreFacade {
  private readonly partners = inject(PartnerService);
  private readonly onboardingService = inject(OnboardingService);
  private readonly compensation = inject(CompensationService);
  private readonly wallet = inject(WalletService);
  private readonly store = inject(StoreService);
  private readonly featureEvents = inject(FeatureEventsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly error = signal<string | null>(null);
  readonly exportError = signal<string | null>(null);
  readonly exportNotice = signal<string | null>(null);
  readonly partner = signal<PartnerInterface | null>(null);
  readonly onboarding = signal<OnboardingStatus | null>(null);
  private readonly compensationData = signal<MyCompensation | null>(null);
  private readonly walletRows = signal<WalletTransaction[]>([]);
  private readonly storeData = signal<StoreEarnings | null>(null);
  private loaded = false;

  readonly recordsCount = computed(() =>
    (this.compensationData()?.entries.length ?? 0)
    + this.walletRows().length
    + (this.storeData()?.paidOrders ?? 0),
  );

  readonly complianceItems = computed<ComplianceItem[]>(() => {
    const partner = this.partner();
    const kyc = partner?.kycStatus;
    const profileComplete = this.profileComplete();
    const consent = this.consentCompliance();
    return [
      {
        key: 'identity',
        title: 'Identity verification',
        detail: this.kycDetail(),
        label: this.kycLabel(kyc),
        tone: kyc === 'verified' ? 'ok' : kyc === 'pending' ? 'pending' : 'action',
        icon: 'verified_user',
        link: '/dashboard/settings/verification',
        action: kyc === 'verified' ? 'View' : 'Review',
      },
      {
        key: 'profile',
        title: 'Profile & delivery details',
        detail: profileComplete
          ? 'Your phone and activation delivery address are saved.'
          : 'Add your phone and delivery address so activation and records stay accurate.',
        label: profileComplete ? 'Complete' : 'Incomplete',
        tone: profileComplete ? 'ok' : 'action',
        icon: 'badge',
        link: '/dashboard/settings/profiles',
        action: 'Edit',
      },
      {
        key: 'payout',
        title: 'Payout readiness',
        detail: this.payoutReady()
          ? 'KYC is verified — withdrawals can go to your verified payout account.'
          : 'Verify your identity before withdrawing earnings.',
        label: this.payoutReady() ? 'Ready' : 'Pending',
        tone: this.payoutReady() ? 'ok' : 'action',
        icon: 'account_balance',
        link: '/dashboard/settings/billing',
        action: 'Billing',
      },
      {
        key: 'consent',
        title: 'Consent & communication',
        detail: consent.detail,
        label: consent.label,
        tone: consent.tone,
        icon: 'handshake',
        link: '/dashboard/settings/profiles',
        action: 'Manage',
      },
    ];
  });

  readonly complianceDone = computed(() => this.complianceItems().filter((item) => item.tone === 'ok').length);
  readonly complianceTotal = computed(() => this.complianceItems().length);
  readonly score = computed(() => Math.round((this.complianceDone() / Math.max(1, this.complianceTotal())) * 100));
  readonly statusTone = computed<ComplianceTone>(() => {
    if (this.loading()) return 'pending';
    const items = this.complianceItems();
    if (items.every((item) => item.tone === 'ok')) return 'ok';
    if (items.some((item) => item.tone === 'action')) return 'action';
    return 'pending';
  });
  readonly statusLabel = computed(() => {
    if (this.statusTone() === 'ok') return 'In good standing';
    if (this.statusTone() === 'action') return 'Action needed';
    return 'Review in progress';
  });
  readonly attentionLabel = computed(() => {
    const missing = this.complianceTotal() - this.complianceDone();
    if (missing <= 0) return 'Everything is up to date.';
    return `${missing} item${missing === 1 ? '' : 's'} need${missing === 1 ? 's' : ''} your attention.`;
  });

  readonly memberSince = computed(() => this.dateLabel(this.onboarding()?.partner?.createdAt));
  readonly accountLabel = computed(() => (this.partner()?.accountState ?? this.onboarding()?.partner?.accountState) === 'partner'
    ? 'Activated partner'
    : 'Member');
  readonly sponsorName = computed(() => {
    const sponsor = this.onboarding()?.sponsor;
    if (!sponsor) return 'Not assigned';
    return sponsor.name || (sponsor.username ? `@${sponsor.username}` : 'Direct sponsor');
  });
  readonly emailVerified = computed(() => !!this.onboarding()?.partner?.emailVerified);
  readonly latestKycReview = computed(() => this.dateLabel(this.onboarding()?.kyc?.reviewedAt));
  readonly consentLabel = computed(() => this.consentCompliance().label);
  readonly consentDetail = computed(() => this.consentCompliance().detail);

  load(): void {
    if (this.loaded) return;
    this.loaded = true;
    forkJoin({
      partner: this.partners.getSharedPartnerData$.pipe(
        filter((value): value is PartnerInterface => !!value),
        take(1),
        catchError(() => of(null)),
      ),
      onboarding: this.onboardingService.status().pipe(catchError(() => of(null))),
      compensation: this.compensation.me().pipe(catchError(() => of(null))),
      wallet: this.wallet.history().pipe(catchError(() => of([]))),
      store: this.store.earnings().pipe(catchError(() => of(null))),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ partner, onboarding, compensation, wallet, store }) => {
        this.partner.set(partner ?? null);
        this.onboarding.set(onboarding?.data ?? null);
        this.compensationData.set(compensation?.data ?? null);
        this.walletRows.set(wallet ?? []);
        this.storeData.set(store?.data ?? null);
        this.loading.set(false);
      },
      error: (err: ApiError) => {
        this.error.set(userError(err));
        this.loading.set(false);
      },
    });
  }

  retry(): void {
    this.loaded = false;
    this.loading.set(true);
    this.error.set(null);
    this.load();
  }

  kycLabel(status?: string): string {
    switch (status) {
      case 'verified': return 'Verified';
      case 'pending': return 'Under review';
      case 'rejected': return 'Rejected';
      default: return 'Not started';
    }
  }

  kycDetail(): string {
    const kyc = this.onboarding()?.kyc;
    if (!kyc) return 'Complete the identity step to unlock withdrawals and high-trust actions.';
    if (kyc.status === 'verified') return `Verified ${this.dateLabel(kyc.reviewedAt)}`.replace(' —', '');
    if (kyc.status === 'pending') return 'Submitted — review is in progress.';
    if (kyc.status === 'rejected') return kyc.reviewNote || 'Review the rejection note and resubmit.';
    return 'Complete the identity step to unlock withdrawals.';
  }

  payoutReady(): boolean {
    return this.partner()?.kycStatus === 'verified';
  }

  exportData(): void {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.exportNotice.set(null);
    this.exportError.set(null);
    forkJoin({
      partner: this.partners.getSharedPartnerData$.pipe(
        filter((value): value is PartnerInterface => !!value),
        take(1),
        catchError(() => of(null)),
      ),
      onboarding: this.onboardingService.status().pipe(catchError(() => of(null))),
      compensation: this.compensation.me().pipe(catchError(() => of(null))),
      wallet: this.wallet.history().pipe(catchError(() => of([]))),
      store: this.store.earnings().pipe(catchError(() => of(null))),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        const payload = {
          exportedAt: new Date().toISOString(),
          account: data.partner,
          onboarding: data.onboarding?.data ?? null,
          earnings: data.compensation?.data ?? null,
          wallet: data.wallet ?? [],
          storeEarnings: data.store?.data ?? null,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `marketspase-my-data-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
        this.exportNotice.set('Your data export has been downloaded.');
        this.featureEvents.track('trust_data_export', 'trust_center');
      },
      error: (err: ApiError) => {
        this.exporting.set(false);
        this.exportError.set(userError(err));
      },
    });
  }

  private profileComplete(): boolean {
    const partner = this.partner();
    const filled = (value: unknown) => String(value ?? '').trim().length > 0;
    return filled(partner?.phone)
      && filled(partner?.address?.street)
      && filled(partner?.address?.city)
      && filled(partner?.address?.state);
  }

  private consentCompliance(): { label: string; detail: string; tone: ComplianceTone } {
    const partner = this.partner();
    const preference = partner?.mentorContactPreference;
    if (!preference) {
      return {
        label: 'Not set',
        detail: 'Choose how your direct mentor may contact you during onboarding.',
        tone: 'action',
      };
    }
    if (preference === 'prefer_not_now') {
      return {
        label: 'Paused',
        detail: 'No direct mentor outreach is active. You can change this in your profile.',
        tone: 'ok',
      };
    }
    if (preference === 'in_app') {
      return {
        label: 'In-app only',
        detail: 'Mentor conversations stay inside MarketSpase — no phone or email shared.',
        tone: 'ok',
      };
    }
    if (partner?.mentorContactConsentAt) {
      return {
        label: 'Recorded',
        detail: `Consent recorded ${this.dateLabel(partner.mentorContactConsentAt)} for ${preference}.`,
        tone: 'ok',
      };
    }
    return {
      label: 'Consent needed',
      detail: 'Agree to share your chosen contact channel before your mentor can reach out.',
      tone: 'action',
    };
  }

  private dateLabel(value?: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
