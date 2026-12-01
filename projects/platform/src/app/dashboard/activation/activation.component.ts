import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AuthService } from '../../core/auth/auth.service';
import { ApiError, userError } from '../../core/http/api-error';
import { OnboardingService } from '../../core/onboarding/onboarding.service';
import { PartnerInterface, PartnerService } from '../../_common/services/partner.service';
import {
  ActivationTier,
  MentorContactPreference,
  OnboardingStatus,
  ShippingInput,
  StarterProduct,
} from '../../core/onboarding/onboarding.models';
import { States } from '../../_common/services/countries';

type ActivationStep = 'plan' | 'details' | 'review';

interface ActivationStepDef {
  key: ActivationStep;
  label: string;
  short: string;
  hint: string;
}

interface MentorOption {
  value: MentorContactPreference;
  label: string;
  hint: string;
  icon: string;
}

@Component({
  selector: 'async-activation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    PageSkeletonComponent,
    ReactiveFormsModule,
    RouterModule,
  ],
  templateUrl: './activation.component.html',
  styleUrls: ['./activation.component.scss'],
})
export class ActivationComponent implements OnInit {
  private readonly onboarding = inject(OnboardingService);
  private readonly partnerSvc = inject(PartnerService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private checkoutKey = this.newCheckoutKey();
  private upgradeKey = this.newUpgradeKey();
  private identityAutoCompleteRequested = false;

  protected readonly device = inject(DeviceService);
  protected readonly loading = signal(true);
  protected readonly busy = signal<'kyc' | 'order' | 'upgrade' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly status = signal<OnboardingStatus | null>(null);
  protected readonly products = signal<StarterProduct[]>([]);
  protected readonly justActivated = signal(false);
  protected readonly justUpgraded = signal(false);
  protected readonly upgradeOpen = signal(false);
  protected readonly activeImage = signal(0);
  protected readonly zooming = signal(false);
  protected readonly zoomOrigin = signal('50% 50%');
  protected readonly lightboxOpen = signal(false);
  protected readonly selectedTier = signal<ActivationTier>('essential');
  protected readonly step = signal<ActivationStep>('plan');

  protected readonly steps: ActivationStepDef[] = [
    { key: 'plan', label: 'Choose plan', short: 'Plan', hint: 'Essential or Signature' },
    { key: 'details', label: 'Delivery', short: 'Delivery', hint: 'Address and mentor' },
    { key: 'review', label: 'Review & pay', short: 'Pay', hint: 'Confirm from wallet' },
  ];

  protected readonly mentorOptions: MentorOption[] = [
    { value: 'in_app', label: 'In-app chat', hint: 'Message inside MarketSpase', icon: 'forum' },
    { value: 'whatsapp', label: 'WhatsApp', hint: 'Chat on your saved number', icon: 'chat' },
    { value: 'phone', label: 'Phone call', hint: 'A short onboarding call', icon: 'call' },
    { value: 'email', label: 'Email', hint: 'Sent to your account email', icon: 'mail' },
    { value: 'prefer_not_now', label: 'Not right now', hint: 'You can change this later', icon: 'do_not_disturb_on' },
  ];

  protected readonly partner = computed(() => this.status()?.partner ?? null);
  protected readonly sponsor = computed(() => this.status()?.sponsor ?? null);
  protected readonly order = computed(() => this.status()?.activationOrder ?? null);
  protected readonly upgrade = computed(() => this.status()?.upgrade ?? null);
  protected readonly queue = computed(() => this.status()?.queue ?? null);
  protected readonly product = computed(() => {
    const products = this.products();
    return products.find((plan) => plan.tier === this.selectedTier())
      ?? products[0]
      ?? null;
  });
  protected readonly gallery = computed(() => {
    const product = this.product();
    if (!product) return [];
    const images = product.images?.length
      ? product.images
      : [{ url: product.imageUrl, alt: product.name }];
    return images
      .filter((image) => !!image.url)
      .map((image) => ({ src: image.url, alt: image.alt || product.name }));
  });
  protected readonly currentImage = computed(() => {
    const images = this.gallery();
    if (images.length === 0) return null;
    return images[Math.min(this.activeImage(), images.length - 1)] ?? images[0];
  });
  protected readonly stepIndex = computed(() => (
    this.steps.findIndex((item) => item.key === this.step())
  ));
  protected readonly wallet = computed(() => this.partner()?.balance ?? 0);
  /** Cash only: bonus credit cannot fund a first activation. */
  protected readonly cashAvailable = computed(() => {
    const partner = this.partner();
    if (!partner) return 0;
    return typeof partner.withdrawableBalance === 'number'
      ? partner.withdrawableBalance
      : Math.max(partner.balance - (partner.bonusBalance ?? 0), 0);
  });
  protected readonly bonusLocked = computed(() => (
    Math.max(this.wallet() - this.cashAvailable(), 0)
  ));
  protected readonly isPartner = computed(() => this.partner()?.accountState === 'partner');
  protected readonly kycStatus = computed(() => this.partner()?.kycStatus ?? 'not_started');
  protected readonly kycSubmitted = computed(() => this.kycStatus() === 'verified');
  protected readonly walletReady = computed(() => {
    const product = this.product();
    return !!product && this.cashAvailable() >= product.price;
  });
  protected readonly shortfall = computed(() => {
    const product = this.product();
    if (!product) return 0;
    return Math.max(0, product.price - this.cashAvailable());
  });
  protected readonly upgradeReady = computed(() => {
    const quote = this.upgrade();
    return !!quote?.eligible && quote.price !== null && this.wallet() >= quote.price;
  });
  protected readonly upgradeShortfall = computed(() => {
    const price = this.upgrade()?.price ?? 0;
    return Math.max(0, price - this.wallet());
  });
  protected readonly queueCopy = computed(() => {
    const entry = this.queue();
    if (!entry) return 'Your allocation entry is being prepared.';
    if (entry.status === 'queued') {
      return entry.position
        ? `You are queued for allocation and currently hold position #${entry.position}.`
        : 'You are in the allocation queue. Position updates as earlier activations are placed.';
    }
    if (entry.status === 'allocated') {
      return 'You have been allocated to a campaign owner. Your mentor will contact you with the next campaign steps.';
    }
    return 'Your queue entry is closed. Contact support if this is unexpected.';
  });
  protected readonly primaryLabel = computed(() => {
    if (this.step() === 'review') {
      return `Activate and pay ₦${this.naira(this.product()?.price ?? 0)}`;
    }
    return this.step() === 'plan' ? 'Continue to delivery' : 'Review activation';
  });

  protected readonly states = States;

  protected readonly shippingForm = this.fb.nonNullable.group({
    fullName: ['', Validators.required],
    phone: ['', [Validators.required, Validators.pattern(/^[+0-9][0-9\s-]{6,19}$/)]],
    street: ['', [Validators.required, Validators.minLength(3)]],
    city: ['', Validators.required],
    state: ['', Validators.required],
    country: ['Nigeria', Validators.required],
    notes: [''],
  });

  protected readonly mentorForm = this.fb.nonNullable.group({
    preference: ['in_app' as MentorContactPreference],
    consent: [false],
  });

  protected readonly confirmationForm = this.fb.nonNullable.group({
    agree: [false, Validators.requiredTrue],
  });

  protected needsMentorConsent(): boolean {
    return ['email', 'whatsapp', 'phone'].includes(this.mentorForm.controls.preference.value);
  }

  ngOnInit(): void {
    this.refresh();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closeLightbox();
    this.closeUpgrade();
  }

  private newCheckoutKey(): string {
    return globalThis.crypto?.randomUUID?.()
      ?? `activation-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  private newUpgradeKey(): string {
    return globalThis.crypto?.randomUUID?.()
      ?? `upgrade-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  protected naira(value: number): string {
    return new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 }).format(value || 0);
  }

  protected planImage(plan: StarterProduct): string {
    return plan.imageUrl || plan.images?.[0]?.url || '';
  }

  protected planLabel(tier: ActivationTier | undefined): string {
    return tier === 'essential' ? 'Essential' : 'Signature';
  }

  protected selectPlan(tier: ActivationTier): void {
    if (this.isPartner() || this.selectedTier() === tier) return;
    this.selectedTier.set(tier);
    this.activeImage.set(0);
    this.closeLightbox();
    // A different product must not replay the previous plan's order.
    this.checkoutKey = this.newCheckoutKey();
    this.confirmationForm.reset({ agree: false });
  }

  protected openStep(step: ActivationStep): void {
    const target = this.steps.findIndex((item) => item.key === step);
    if (target < 0 || target >= this.stepIndex()) return;
    this.step.set(step);
    this.error.set(null);
    this.scrollToWizard();
  }

  protected next(): void {
    if (this.busy()) return;
    if (this.step() === 'plan') {
      this.goToDetails();
      return;
    }
    if (this.step() === 'details') {
      this.goToReview();
      return;
    }
    this.pay();
  }

  protected back(): void {
    if (this.busy()) return;
    const current = this.stepIndex();
    if (current <= 0) return;
    this.step.set(this.steps[current - 1].key);
    this.error.set(null);
    this.scrollToWizard();
  }

  protected goToDetails(): void {
    if (!this.product()) return;
    this.error.set(null);
    this.step.set('details');
    this.scrollToWizard();
  }

  protected goToReview(): void {
    if (!this.product()) return;
    if (this.shippingForm.invalid) {
      this.shippingForm.markAllAsTouched();
      this.showError('Complete the delivery details before continuing.');
      return;
    }
    if (!this.mentorReady()) {
      this.showError('Agree to share your chosen contact channel with your mentor.');
      return;
    }
    this.error.set(null);
    this.step.set('review');
    this.scrollToWizard();
  }

  protected setMentorPreference(value: MentorContactPreference): void {
    this.mentorForm.controls.preference.setValue(value);
    if (!this.needsMentorConsent()) {
      this.mentorForm.controls.consent.setValue(false);
    }
  }

  protected mentorLabel(): string {
    const current = this.mentorForm.controls.preference.value;
    return this.mentorOptions.find((option) => option.value === current)?.label ?? 'In-app chat';
  }

  protected selectImage(index: number): void {
    const images = this.gallery();
    if (index < 0 || index >= images.length) return;
    this.activeImage.set(index);
    this.zoomOrigin.set('50% 50%');
    this.zooming.set(false);
  }

  protected onZoomMove(event: MouseEvent): void {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(Math.max(((event.clientX - rect.left) / rect.width) * 100, 0), 100);
    const y = Math.min(Math.max(((event.clientY - rect.top) / rect.height) * 100, 0), 100);
    this.zoomOrigin.set(`${x}% ${y}%`);
    this.zooming.set(true);
  }

  protected onZoomLeave(): void {
    this.zooming.set(false);
    this.zoomOrigin.set('50% 50%');
  }

  protected openLightbox(): void {
    if (!this.currentImage()) return;
    this.zooming.set(false);
    this.lightboxOpen.set(true);
  }

  protected closeLightbox(): void {
    this.lightboxOpen.set(false);
    this.zooming.set(false);
    this.zoomOrigin.set('50% 50%');
  }

  protected submitKyc(): void {
    if (this.busy()) return;

    this.busy.set('kyc');
    this.error.set(null);
    this.onboarding.submitKyc({}).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(null)),
    ).subscribe({
      next: (response) => {
        this.status.update((current) => current ? {
          ...current,
          kyc: response.data,
          partner: { ...current.partner, kycStatus: response.data.status },
        } : current);
      },
      error: (err: ApiError) => this.showError(userError(err)),
    });
  }

  /**
   * The identity step is document-free for now, so members should not have to
   * click a manual button. Submit it once when the page loads; if the request
   * fails, the visible button remains as a retry.
   */
  private autoCompleteIdentity(status: OnboardingStatus): void {
    if (this.identityAutoCompleteRequested) return;
    if (status.partner.accountState !== 'member') return;
    if ((status.partner.kycStatus ?? 'not_started') !== 'not_started') return;
    this.identityAutoCompleteRequested = true;
    this.submitKyc();
  }

  protected pay(): void {
    const product = this.product();
    const partner = this.partner();
    if (!product || !partner || this.busy()) return;
    if (!this.kycSubmitted()) {
      this.showError('Complete the identity check before paying.');
      return;
    }
    if (this.shippingForm.invalid) {
      this.shippingForm.markAllAsTouched();
      this.step.set('details');
      this.showError('Complete the delivery address before activating.');
      this.scrollToWizard();
      return;
    }
    const mentor = this.mentorForm.getRawValue();
    if (['email', 'whatsapp', 'phone'].includes(mentor.preference) && !mentor.consent) {
      this.showError('Agree to share your chosen contact channel with your mentor.');
      this.step.set('details');
      this.scrollToWizard();
      return;
    }
    if (mentor.preference === 'email' && !partner.email) {
      this.showError('Add an email address before choosing email.');
      return;
    }
    if (['whatsapp', 'phone'].includes(mentor.preference) && !partner.phone) {
      this.showError('Add a phone number before choosing WhatsApp or phone.');
      return;
    }
    if (!this.confirmationForm.valid) {
      this.showError('Confirm that your delivery details are correct before paying.');
      return;
    }
    if (this.cashAvailable() < product.price) {
      this.showError(
        'Your cash balance is too low. Activation is paid from cash only; bonus credit unlocks after activation.',
      );
      return;
    }

    this.busy.set('order');
    this.error.set(null);
    this.onboarding.createOrder({
      productId: product.id,
      shipping: this.shippingForm.getRawValue() as ShippingInput,
      mentorContactPreference: mentor.preference,
      mentorContactConsent: mentor.consent,
      idempotencyKey: this.checkoutKey,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(null)),
    ).subscribe({
      next: (response) => {
        const { order, queue, partner: updated } = response.data;
        this.status.update((current) => current ? {
          ...current,
          partner: updated ?? { ...current.partner, accountState: 'partner' },
          activationOrder: order,
          queue,
        } : current);
        this.selectedTier.set(order.tier ?? product.tier);
        this.justActivated.set(!response.data.repeated);
        this.confirmationForm.reset({ agree: false });
        this.auth.me().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
        this.refreshSharedPartner();
        // Reload the live upgrade quote for the new partner.
        this.refresh(true);
      },
      error: (err: ApiError) => this.showError(userError(err)),
    });
  }

  protected openUpgrade(): void {
    this.upgradeKey = this.newUpgradeKey();
    this.error.set(null);
    this.upgradeOpen.set(true);
  }

  protected closeUpgrade(): void {
    this.upgradeOpen.set(false);
  }

  protected confirmUpgrade(): void {
    const quote = this.upgrade();
    if (!quote?.eligible || this.busy()) return;
    if (this.shippingForm.invalid) {
      this.shippingForm.markAllAsTouched();
      this.showError('Complete the delivery address before upgrading.');
      return;
    }
    if (this.wallet() < (quote.price ?? 0)) {
      this.showError('Fund your wallet with the upgrade amount and try again.');
      return;
    }

    this.busy.set('upgrade');
    this.error.set(null);
    this.onboarding.upgrade({
      shipping: this.shippingForm.getRawValue() as ShippingInput,
      idempotencyKey: this.upgradeKey,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(null)),
    ).subscribe({
      next: (response) => {
        const { order, partner: updated } = response.data;
        this.status.update((current) => current ? {
          ...current,
          partner: updated ?? { ...current.partner, activationTier: 'signature' },
          activationOrder: order,
          upgrade: { ...current.upgrade, eligible: false, reason: 'already_signature' },
        } : current);
        this.selectedTier.set('signature');
        this.justUpgraded.set(!response.data.repeated);
        this.upgradeOpen.set(false);
        this.refreshSharedPartner();
      },
      error: (err: ApiError) => this.showError(userError(err)),
    });
  }

  protected mentorReady(): boolean {
    const mentor = this.mentorForm.getRawValue();
    if (!['email', 'whatsapp', 'phone'].includes(mentor.preference)) return true;
    if (!mentor.consent) return false;
    return mentor.preference === 'email' ? !!this.partner()?.email : !!this.partner()?.phone;
  }

  protected canPay(): boolean {
    return this.kycSubmitted()
      && this.shippingForm.valid
      && this.mentorReady()
      && this.walletReady()
      && this.confirmationForm.valid
      && !this.isPartner();
  }

  protected kycStatusText(): string {
    const status = this.kycStatus();
    if (status === 'verified') return 'Verified';
    if (status === 'pending') return 'Under review';
    if (status === 'rejected') return 'Rejected';
    return 'Not started';
  }

  protected kycTone(): 'success' | 'warning' | 'danger' | 'muted' {
    const status = this.kycStatus();
    if (status === 'verified') return 'success';
    if (status === 'pending') return 'warning';
    if (status === 'rejected') return 'danger';
    return 'muted';
  }

  private refresh(silent = false): void {
    if (!silent) this.loading.set(true);
    this.error.set(null);
    forkJoin({
      status: this.onboarding.status(),
      products: this.onboarding.products(),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ status, products }) => {
        this.status.set(status.data);
        this.products.set(products.data);
        if (status.data.partner.accountState === 'partner') {
          this.selectedTier.set(
            status.data.activationOrder?.tier
              ?? status.data.partner.activationTier
              ?? 'signature',
          );
        } else {
          this.selectedTier.set('essential');
        }
        this.prefill(status.data);
        this.autoCompleteIdentity(status.data);
      },
      error: (err: ApiError) => this.showError(userError(err)),
    });
  }

  private prefill(status: OnboardingStatus): void {
    const name = [status.partner.name, status.partner.surname].filter(Boolean).join(' ').trim();
    const address = status.partner.address;
    this.shippingForm.patchValue({
      fullName: name,
      phone: status.partner.phone,
      street: address?.street ?? '',
      city: address?.city ?? '',
      state: address?.state ?? '',
      country: address?.country ?? 'Nigeria',
    }, { emitEvent: false });
    this.mentorForm.patchValue({
      preference: status.partner.mentorContactPreference ?? 'in_app',
      consent: !!status.partner.mentorContactConsentAt,
    }, { emitEvent: false });
  }

  /** Keep the shared partner cache current so Settings shows the shipping address too. */
  private refreshSharedPartner(): void {
    this.partnerSvc.getPartner({ fresh: true }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res: { success?: boolean; data?: PartnerInterface }) => {
        if (res?.success && res.data) this.partnerSvc.updatePartnerService(res.data);
      },
      error: () => undefined,
    });
  }

  private showError(message: string): void {
    this.error.set(message);
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.querySelector('.alert')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  private scrollToWizard(): void {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.querySelector('.activation-wizard')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }
}
