import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { OnboardingService } from '../../../core/onboarding/onboarding.service';
import { OnboardingStatus } from '../../../core/onboarding/onboarding.models';
import { CampaignsService } from '../../../core/campaigns/campaigns.service';
import { CompensationService } from '../../../core/compensation/compensation.service';
import { MyCompensation } from '../../../core/compensation/compensation.models';
import {
  CampaignAnalytics,
  GrowthCampaign,
  MyAllocation,
  PlacedPartner,
} from '../../../core/campaigns/campaigns.models';
import { ApiError, userError } from '../../../core/http/api-error';
import { States } from '../../../_common/services/countries';
import { CampaignAnalyticsDialogComponent } from '../analytics/campaign-analytics.component';
import { FeatureEventsService } from '../../../core/analytics/feature-events.service';
import { UiFeedbackService } from '../../../core/ui/ui-feedback.service';

type CampaignTab = 'studio' | 'campaigns' | 'roi' | 'placement';
type WizardStep = 1 | 2 | 3 | 4;

/**
 * @title Partner acquisition — native mobile setup.
 *
 * The desktop page is a studio plus side summary. Mobile turns funding into a
 * four-step setup flow with an acquisition-wallet hero, then keeps portfolio,
 * ROI and placement as scannable native views. Desktop is untouched.
 */
@Component({
  selector: 'async-campaigns-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    MatButtonModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatSelectModule,
    MatTooltipModule,
    PageSkeletonComponent,
    ReactiveFormsModule,
    RouterModule,
  ],
  templateUrl: './campaigns.component.html',
  styleUrls: ['./campaigns.component.scss', '../form-fields.scss'],
  providers: [provideNativeDateAdapter()],
})
export class CampaignsMobileComponent implements OnInit {
  private readonly onboarding = inject(OnboardingService);
  private readonly campaignsService = inject(CampaignsService);
  private readonly compensationService = inject(CompensationService);
  private readonly featureEvents = inject(FeatureEventsService);
  private readonly ui = inject(UiFeedbackService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly costPerProspect = 550;
  protected readonly minProspects = 2;
  protected readonly minBudget = this.costPerProspect * this.minProspects;
  protected readonly allStates = '__all__';
  protected readonly states = States;
  protected readonly today = new Date();
  private lastStates: string[] = [this.allStates];
  protected readonly categories = [
    'Health optimization',
    'Financial leverage system',
    'Network marketing',
    'Online business opportunity',
    'Personal development',
    'Wealth & investing',
    'Fitness & wellness',
    'Beauty & skincare',
    'Business & entrepreneurship',
    'Education & skills',
    'Real estate',
    'Youth empowerment',
  ];

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly status = signal<OnboardingStatus | null>(null);
  protected readonly campaigns = signal<GrowthCampaign[]>([]);
  protected readonly allocation = signal<MyAllocation | null>(null);
  protected readonly placedPartners = signal<PlacedPartner[]>([]);
  protected readonly compensation = signal<MyCompensation | null>(null);
  protected readonly roi = signal<Record<string, CampaignAnalytics>>({});
  protected readonly roiLoading = signal(false);
  protected readonly copiedCampaignId = signal<string | null>(null);
  protected readonly tab = signal<CampaignTab>('studio');
  protected readonly step = signal<WizardStep>(1);
  protected readonly stepError = signal<string | null>(null);
  protected readonly stepTitles = ['Campaign basics', 'Reach & capacity', 'Budget & schedule', 'Review & launch'];
  protected readonly stepLedes = [
    'Name the campaign and choose the growth theme.',
    'Decide how many activated partners this campaign can receive and where they should come from.',
    'Set the budget, flight dates and check your wallet coverage.',
    'Review the details, add a brief and fund the campaign.',
  ];
  protected readonly wizardSteps: WizardStep[] = [1, 2, 3, 4];

  protected readonly partner = computed(() => this.status()?.partner ?? null);
  protected readonly wallet = computed(() => Number(this.partner()?.balance ?? 0));
  protected readonly eligible = computed(() => {
    const partner = this.partner();
    if (!partner) return false;
    if (partner.capabilities?.canFundCampaign === true) return true;
    return partner.kycStatus === 'verified' && !partner.capabilities?.suspended;
  });
  protected readonly stepTitle = computed(() => this.stepTitles[this.step() - 1]);
  protected readonly stepLede = computed(() => this.stepLedes[this.step() - 1]);

  protected readonly totals = computed(() => {
    const list = this.campaigns();
    const total = list.reduce((sum, campaign) => sum + Number(campaign.budget?.total ?? 0), 0);
    const spent = list.reduce((sum, campaign) => sum + Number(campaign.budget?.spent ?? 0), 0);
    const remaining = list.reduce((sum, campaign) => sum + Number(campaign.budget?.remaining ?? 0), 0);
    const active = list.filter((campaign) => campaign.status === 'Active').length;
    return { total, spent, remaining, active };
  });

  protected readonly roiTotals = computed(() => {
    let spent = 0;
    let signups = 0;
    let activated = 0;
    let retained = 0;
    let eligible = 0;
    let commission = 0;
    for (const campaign of this.campaigns()) {
      commission += this.campaignEarnings(campaign.id);
      const analytics = this.roi()[campaign.id];
      if (!analytics) continue;
      spent += Number(campaign.budget.spent ?? 0);
      signups += Number(analytics.summary.signups ?? 0);
      activated += Number(analytics.summary.activated ?? 0);
      retained += Number(analytics.summary.retained7 ?? 0);
      eligible += Number(analytics.summary.eligible7 ?? 0);
    }
    return {
      spent,
      signups,
      activated,
      commission,
      payback: spent > 0 ? Math.round((commission / spent) * 100) : null,
      costPerActivated: activated > 0 ? Math.round(spent / activated) : null,
      activationRate: signups > 0 ? Math.round((activated / signups) * 100) : null,
      retentionRate: eligible > 0 ? Math.round((retained / eligible) * 100) : null,
    };
  });

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(80)]],
    category: ['Network marketing'],
    brief: [''],
    budgetAmount: [this.minBudget, [Validators.required, Validators.min(this.minBudget)]],
    capacityTotal: [this.minProspects, [Validators.required, Validators.min(this.minProspects), Validators.max(20)]],
    maxPerWeek: [2, [Validators.required, Validators.min(1), Validators.max(10)]],
    targetStates: [[this.allStates], Validators.required],
    startAt: [new Date(), Validators.required],
    endAt: [{ value: null as Date | null, disabled: true }],
    noEndDate: [true],
  });

  ngOnInit(): void {
    this.form.controls.capacityTotal.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const required = this.requiredBudget();
        if (this.form.controls.budgetAmount.value < required) {
          this.form.controls.budgetAmount.setValue(required, { emitEvent: false });
        }
        const maxWeek = Math.min(this.form.controls.maxPerWeek.value, this.formSlots());
        if (maxWeek !== this.form.controls.maxPerWeek.value) {
          this.form.controls.maxPerWeek.setValue(Math.max(maxWeek, 1), { emitEvent: false });
        }
      });
    this.syncEndDateState();
    this.refresh();
  }

  protected refresh(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      status: this.onboarding.status(),
      campaigns: this.campaignsService.mine(),
      allocation: this.campaignsService.myAllocation(),
      placed: this.campaignsService.myPlacedPartners(),
      compensation: this.compensationService.me().pipe(catchError(() => of(null))),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ status, campaigns, allocation, placed, compensation }) => {
        this.status.set(status.data);
        this.campaigns.set(campaigns.data);
        this.allocation.set(allocation.data);
        this.placedPartners.set(placed.data);
        this.compensation.set(compensation?.data ?? null);
        this.loadRoi(campaigns.data);
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected setTab(tab: CampaignTab): void {
    this.tab.set(tab);
    if (tab === 'roi') this.featureEvents.track('roi_tab_view', 'campaign_roi');
  }

  protected startCampaign(): void {
    this.setTab('studio');
    this.step.set(1);
    this.stepError.set(null);
    this.scrollToWizard();
  }

  protected nextStep(): void {
    if (this.busy()) return;
    if (!this.stepValid(this.step())) {
      this.markStepTouched(this.step());
      this.stepError.set(null);
      return;
    }
    this.stepError.set(null);
    this.step.set(Math.min(4, this.step() + 1) as WizardStep);
    this.scrollToWizard();
  }

  protected prevStep(): void {
    if (this.step() === 1) return;
    this.stepError.set(null);
    this.step.set(Math.max(1, this.step() - 1) as WizardStep);
    this.scrollToWizard();
  }

  private stepValid(step: WizardStep): boolean {
    const controls = this.form.controls;
    if (step === 1) return controls.name.valid;
    if (step === 2) {
      return controls.capacityTotal.valid
        && controls.maxPerWeek.valid
        && !this.maxWeekInvalid()
        && controls.targetStates.valid;
    }
    if (step === 3) {
      return controls.budgetAmount.valid
        && this.budgetCoverage()
        && !this.endDateMissing()
        && !this.dateRangeInvalid();
    }
    return this.form.valid
      && this.budgetCoverage()
      && !this.maxWeekInvalid()
      && !this.endDateMissing()
      && !this.dateRangeInvalid();
  }

  private markStepTouched(step: WizardStep): void {
    const controls = this.form.controls;
    if (step === 1) {
      controls.name.markAsTouched();
      return;
    }
    if (step === 2) {
      controls.capacityTotal.markAsTouched();
      controls.maxPerWeek.markAsTouched();
      controls.targetStates.markAsTouched();
      return;
    }
    controls.budgetAmount.markAsTouched();
    controls.startAt.markAsTouched();
    controls.endAt.markAsTouched();
  }

  private scrollToWizard(): void {
    if (typeof document === 'undefined') return;
    setTimeout(() => {
      document.querySelector<HTMLElement>('.wizard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  protected formBudget(): number {
    return Number(this.form.controls.budgetAmount.value ?? 0);
  }

  protected formSlots(): number {
    return Number(this.form.controls.capacityTotal.value ?? 0);
  }

  protected formMaxPerWeek(): number {
    return Number(this.form.controls.maxPerWeek.value ?? 0);
  }

  protected maxWeekInvalid(): boolean {
    const value = this.formMaxPerWeek();
    return value < 1 || value > this.formSlots();
  }

  protected requiredBudget(): number {
    return Math.max(this.minBudget, this.formSlots() * this.costPerProspect);
  }

  protected budgetCoverage(): boolean {
    return this.formBudget() >= this.requiredBudget();
  }

  protected endDateMissing(): boolean {
    return !this.form.controls.noEndDate.value && !this.form.controls.endAt.value;
  }

  protected dateRangeInvalid(): boolean {
    const start = this.form.controls.startAt.value;
    const end = this.form.controls.endAt.value;
    if (!start || !end || this.form.controls.noEndDate.value) return false;
    return end.getTime() < start.getTime();
  }

  protected onNoEndDateChange(noEndDate: boolean): void {
    if (noEndDate) {
      this.form.controls.endAt.disable({ emitEvent: false });
      this.form.controls.endAt.setValue(null, { emitEvent: false });
    } else {
      this.form.controls.endAt.enable({ emitEvent: false });
    }
  }

  /** All states is a UI sentinel; the API treats an empty array as "all". */
  protected onStatesChange(values: string[]): void {
    if (values.length === 0) {
      this.form.controls.targetStates.setValue([this.allStates], { emitEvent: false });
      this.lastStates = [this.allStates];
      return;
    }
    if (values.includes(this.allStates)) {
      const hadAll = this.lastStates.includes(this.allStates);
      const next = hadAll
        ? values.filter((value) => value !== this.allStates)
        : [this.allStates];
      this.form.controls.targetStates.setValue(next, { emitEvent: false });
      this.lastStates = [...next];
      return;
    }
    this.form.controls.targetStates.setValue(values, { emitEvent: false });
    this.lastStates = [...values];
  }

  protected reviewStates(): string {
    const values = this.form.controls.targetStates.value;
    if (!values.length || values.includes(this.allStates)) return 'All states';
    if (values.length <= 3) return values.join(', ');
    return `${values.slice(0, 3).join(', ')} +${values.length - 3}`;
  }

  protected reviewDate(value: Date | null | undefined): string {
    if (!value) return '—';
    return value.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }

  protected shortfall(): number {
    return Math.max(0, Number(this.form.controls.budgetAmount.value ?? 0) - this.wallet());
  }

  protected canFund(): boolean {
    return this.eligible()
      && this.form.valid
      && this.budgetCoverage()
      && !this.maxWeekInvalid()
      && !this.endDateMissing()
      && !this.dateRangeInvalid()
      && this.shortfall() === 0
      && !this.busy();
  }

  protected fund(): void {
    if (this.busy()) return;
    if (!this.canFund()) {
      this.form.markAllAsTouched();
      if (this.shortfall() > 0) {
        this.stepError.set(`Your wallet needs ₦${this.shortfall().toLocaleString()} more to fund this campaign.`);
        return;
      }
      if (!this.budgetCoverage()) {
        this.stepError.set(`Budget must cover ${this.formSlots()} partner slots at ₦${this.costPerProspect.toLocaleString()} each.`);
        return;
      }
      if (this.maxWeekInvalid()) {
        this.stepError.set(`Weekly cap must be between 1 and ${this.formSlots()}.`);
        return;
      }
      this.stepError.set(this.endDateMissing()
        ? 'Choose an end date or tick “No end date”.'
        : this.dateRangeInvalid()
          ? 'End date must be on or after the start date.'
          : 'Check the campaign details before funding.');
      return;
    }
    const value = this.form.getRawValue();
    const start = value.startAt;
    const end = value.endAt;
    const states = value.targetStates.includes(this.allStates) ? [] : value.targetStates;
    this.busy.set(true);
    this.error.set(null);
    this.stepError.set(null);
    this.campaignsService.create({
      name: value.name,
      category: value.category,
      brief: value.brief,
      budgetAmount: Number(value.budgetAmount),
      capacityTotal: Number(value.capacityTotal),
      maxPerWeek: Number(value.maxPerWeek),
      targetStates: states,
      ageRange: 'All',
      gender: 'All',
      ...(start ? { startAt: new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0).toISOString() } : {}),
      ...(!value.noEndDate && end
        ? { endAt: new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59).toISOString() }
        : {}),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => {
        this.form.reset({
          name: '',
          category: 'Network marketing',
          brief: '',
          budgetAmount: this.minBudget,
          capacityTotal: this.minProspects,
          maxPerWeek: 2,
          targetStates: [this.allStates],
          startAt: new Date(),
          endAt: null,
          noEndDate: true,
        });
        this.lastStates = [this.allStates];
        this.syncEndDateState();
        this.step.set(1);
        this.setTab('campaigns');
        this.ui.success('Campaign funded. Allocation begins when the flight starts.');
        this.refresh();
      },
      error: (err: ApiError) => {
        this.ui.error(userError(err));
      },
    });
  }

  private syncEndDateState(): void {
    const noEnd = this.form.controls.noEndDate.value;
    if (noEnd) this.form.controls.endAt.disable({ emitEvent: false });
    else this.form.controls.endAt.enable({ emitEvent: false });
  }

  protected copyTracking(campaign: GrowthCampaign): void {
    const url = String(campaign.trackingUrl ?? '').trim();
    if (!url) return;
    if (!navigator.clipboard?.writeText) {
      this.ui.error('Copying is not available in this browser.');
      return;
    }
    navigator.clipboard.writeText(url).then(
      () => {
        this.copiedCampaignId.set(campaign.id);
        this.ui.success('Campaign link copied.');
        globalThis.setTimeout(() => {
          if (this.copiedCampaignId() === campaign.id) this.copiedCampaignId.set(null);
        }, 2000);
      },
      () => this.ui.error('Could not copy the campaign link.'),
    );
  }

  protected openAnalytics(campaign: GrowthCampaign): void {
    this.featureEvents.track('roi_analytics_open', 'campaign_roi', { campaignId: campaign.id });
    this.dialog.open(CampaignAnalyticsDialogComponent, {
      data: campaign,
      width: '1040px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      panelClass: 'campaign-analytics-panel',
      restoreFocus: true,
    });
  }

  protected async cancel(campaign: GrowthCampaign): Promise<void> {
    const confirmed = await this.ui.confirm({
      title: 'Cancel campaign?',
      message: `“${campaign.name}” will stop and the unspent budget will be returned to your wallet.`,
      confirmText: 'Cancel & refund',
      cancelText: 'Keep campaign',
      tone: 'error',
      icon: 'cancel',
    });
    if (!confirmed) return;
    this.busy.set(true);
    this.campaignsService.cancel(campaign.id, 'Owner cancelled from mobile campaigns page').pipe(
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => {
        this.ui.success('Campaign cancelled. Unspent budget returned.');
        this.refresh();
      },
      error: (err: ApiError) => this.ui.error(userError(err)),
    });
  }

  protected pause(campaign: GrowthCampaign): void {
    this.busy.set(true);
    this.campaignsService.pause(campaign.id).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        this.ui.success('Campaign paused.');
        this.refresh();
      },
      error: (err: ApiError) => this.ui.error(userError(err)),
    });
  }

  protected resume(campaign: GrowthCampaign): void {
    this.busy.set(true);
    this.campaignsService.resume(campaign.id).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        this.ui.success('Campaign resumed.');
        this.refresh();
      },
      error: (err: ApiError) => this.ui.error(userError(err)),
    });
  }

  protected initials(name: string | undefined): string {
    return String(name ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
      .map((part) => part[0]?.toUpperCase()).join('') || 'P';
  }

  protected statusTone(status: GrowthCampaign['status']): string {
    switch (status) {
      case 'Active': return 'active';
      case 'Pending': return 'pending';
      case 'Paused': return 'paused';
      case 'Ended': return 'ended';
      default: return 'cancelled';
    }
  }

  protected budgetPercent(campaign: GrowthCampaign): number {
    const total = Number(campaign.budget.total ?? 0);
    return total > 0 ? Math.min(100, Math.round((Number(campaign.budget.spent ?? 0) / total) * 100)) : 0;
  }

  protected slotsPercent(campaign: GrowthCampaign): number {
    const total = Number(campaign.capacity.total ?? 0);
    return total > 0 ? Math.min(100, Math.round((Number(campaign.capacity.allocated ?? 0) / total) * 100)) : 0;
  }

  protected statesLabel(campaign: GrowthCampaign): string {
    const values = campaign.targetAudience?.states ?? [];
    if (!values.length) return 'All states';
    if (values.length <= 2) return values.join(' · ');
    return `${values.slice(0, 2).join(' · ')} +${values.length - 2}`;
  }

  protected flightLabel(campaign: GrowthCampaign): string {
    const start = campaign.flight.startAt ? new Date(campaign.flight.startAt) : null;
    const end = campaign.flight.endAt ? new Date(campaign.flight.endAt) : null;
    const format = (date: Date) => date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    if (!start) return 'Starts when funded';
    return end ? `${format(start)} – ${format(end)}` : `${format(start)} · continuous`;
  }

  protected roiFor(campaignId: string): CampaignAnalytics | null {
    return this.roi()[campaignId] ?? null;
  }

  protected activationLabel(campaign: GrowthCampaign): string {
    const value = this.roiFor(campaign.id)?.summary.activationRate;
    return value === null || value === undefined ? '—' : `${value}%`;
  }

  protected retentionLabel(campaign: GrowthCampaign): string {
    const value = this.roiFor(campaign.id)?.summary.retentionRate;
    return value === null || value === undefined ? '—' : `${value}%`;
  }

  protected costPerActivated(campaign: GrowthCampaign): number | null {
    const analytics = this.roiFor(campaign.id);
    const activated = Number(analytics?.summary.activated ?? 0);
    if (activated <= 0) return null;
    return Math.round(Number(campaign.budget.spent ?? 0) / activated);
  }

  /** Owner commissions attributable to partners placed by this campaign. */
  protected campaignEarnings(campaignId: string): number {
    const compensation = this.compensation();
    if (!compensation) return 0;
    const partnerIds = new Set(
      this.placedPartners()
        .filter((placement) => placement.campaign?.id === campaignId)
        .map((placement) => placement.partner?.id)
        .filter((id): id is string => !!id),
    );
    if (partnerIds.size === 0) return 0;
    return compensation.entries
      .filter((entry) => !!entry.buyer?.id && partnerIds.has(entry.buyer.id))
      .reduce((sum, entry) => sum + Number(entry.amount ?? 0), 0);
  }

  protected payback(campaign: GrowthCampaign): number | null {
    const spent = Number(campaign.budget.spent ?? 0);
    if (spent <= 0) return null;
    return Math.round((this.campaignEarnings(campaign.id) / spent) * 100);
  }

  protected roiSignal(campaign: GrowthCampaign): { label: string; tone: 'strong' | 'watch' | 'weak' | 'early' } {
    const analytics = this.roiFor(campaign.id);
    if (!analytics || Number(analytics.summary.signups ?? 0) === 0) return { label: 'Collecting', tone: 'early' };
    const activation = Number(analytics.summary.activationRate ?? 0);
    const retention = analytics.summary.retentionRate;
    if (activation >= 50 && (retention === null || retention >= 60)) return { label: 'Strong', tone: 'strong' };
    if (activation >= 25) return { label: 'Watch', tone: 'watch' };
    return { label: 'Weak', tone: 'weak' };
  }

  private loadRoi(campaigns: GrowthCampaign[]): void {
    if (campaigns.length === 0) {
      this.roi.set({});
      this.roiLoading.set(false);
      return;
    }
    this.roiLoading.set(true);
    const requests = campaigns.map((campaign) => this.campaignsService.analytics(campaign.id, 30).pipe(catchError(() => of(null))));
    forkJoin(requests).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => {
        const map: Record<string, CampaignAnalytics> = {};
        rows.forEach((row, index) => {
          if (row?.data) map[campaigns[index].id] = row.data;
        });
        this.roi.set(map);
        this.roiLoading.set(false);
      },
      error: () => this.roiLoading.set(false),
    });
  }
}
