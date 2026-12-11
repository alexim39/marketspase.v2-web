import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { finalize } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { CampaignsService } from '../../../core/campaigns/campaigns.service';
import {
  AdminAllocationRow,
  AdminGrowthCampaign,
  AdminGrowthCampaignsEnvelope,
  CampaignAttributionRow,
  CampaignQueueRow,
} from '../../../core/campaigns/campaigns.models';
import { ApiError, userError } from '../../../core/http/api-error';

type CampaignMeta = AdminGrowthCampaignsEnvelope['meta'];

@Component({
  selector: 'async-admin-growth',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    EmptyStateComponent,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatSnackBarModule,
    PageHeaderComponent,
  ],
  templateUrl: './admin-growth.component.html',
  styleUrls: ['./admin-growth.component.scss'],
})
export class AdminGrowthComponent implements OnInit {
  private readonly campaignsService = inject(CampaignsService);
  private readonly snack = inject(MatSnackBar);

  protected readonly filters = [
    { label: 'Active', value: 'Active' },
    { label: 'Pending', value: 'Pending' },
    { label: 'Paused', value: 'Paused' },
    { label: 'Ended', value: 'Ended' },
    { label: 'Cancelled', value: 'Cancelled' },
    { label: 'All', value: '' },
  ];

  protected readonly status = signal('Active');
  protected readonly campaigns = signal<AdminGrowthCampaign[]>([]);
  protected readonly campaignPage = signal(1);
  protected readonly campaignMeta = signal<CampaignMeta | null>(null);
  protected readonly activeCampaignList = signal<AdminGrowthCampaign[]>([]);
  protected readonly queue = signal<CampaignQueueRow[]>([]);
  protected readonly attribution = signal<CampaignAttributionRow[]>([]);
  protected readonly allocations = signal<AdminAllocationRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly queueLoading = signal(false);
  protected readonly attributionLoading = signal(false);
  protected readonly allocationsLoading = signal(false);
  protected readonly allocating = signal(false);
  protected readonly busyId = signal<string | null>(null);
  protected readonly reversingId = signal<string | null>(null);
  protected readonly reverseTarget = signal<AdminAllocationRow | null>(null);
  protected readonly reverseReason = signal('');
  protected readonly overrideCampaignId = signal('');
  protected readonly overridePartnerId = signal('');
  protected readonly overrideReason = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly rejectTarget = signal<AdminGrowthCampaign | null>(null);
  protected readonly rejectReason = signal('');
  protected readonly endTarget = signal<AdminGrowthCampaign | null>(null);
  protected readonly spentAmount = signal(0);
  protected readonly endNote = signal('');

  protected readonly campaignTotal = computed(() => (
    this.campaignMeta()?.total ?? this.campaigns().length
  ));

  protected readonly campaignPages = computed(() => Math.max(1, this.campaignMeta()?.pages ?? 1));

  protected readonly campaignPageNumber = computed(() => this.campaignMeta()?.page ?? this.campaignPage());

  protected readonly budgetSummary = computed(() => {
    const rows = this.activeCampaignList();
    const total = rows.reduce((sum, campaign) => sum + Number(campaign.budget.total ?? 0), 0);
    const spent = rows.reduce((sum, campaign) => sum + Number(campaign.budget.spent ?? 0), 0);
    const remaining = rows.reduce((sum, campaign) => sum + Number(campaign.budget.remaining ?? 0), 0);
    const allocated = rows.reduce((sum, campaign) => sum + Number(campaign.capacity.allocated ?? 0), 0);
    const capacity = rows.reduce((sum, campaign) => sum + Number(campaign.capacity.total ?? 0), 0);
    return {
      count: rows.length,
      total,
      spent,
      remaining,
      allocated,
      capacity,
      spendPct: total > 0 ? Math.min(100, Math.max(0, (spent / total) * 100)) : 0,
      fillPct: capacity > 0 ? Math.min(100, Math.max(0, (allocated / capacity) * 100)) : 0,
    };
  });

  ngOnInit(): void {
    this.reload();
  }

  protected setStatus(value: string): void {
    this.status.set(value);
    this.cancelPanels();
    this.cancelReverse();
    this.campaignPage.set(1);
    this.loadCampaigns(1);
  }

  protected reload(): void {
    this.loadCampaigns(this.campaignPage());
    this.loadActiveCampaigns();
    this.loadQueue();
    this.loadAllocations();
    this.loadAttribution();
  }

  protected pageCampaigns(direction: 1 | -1): void {
    const next = Math.min(this.campaignPages(), Math.max(1, this.campaignPageNumber() + direction));
    if (next === this.campaignPageNumber()) return;
    this.cancelPanels();
    this.cancelReverse();
    this.campaignPage.set(next);
    this.loadCampaigns(next);
  }

  protected statusClass(status: string): string {
    if (status === 'Active') return 'dp-status dp-status--ok';
    if (status === 'Pending') return 'dp-status dp-status--warn';
    if (status === 'Paused') return 'dp-status dp-status--info';
    if (status === 'Cancelled') return 'dp-status dp-status--bad';
    return 'dp-status dp-status--neutral';
  }

  protected spendPct(campaign: AdminGrowthCampaign): number {
    const total = Number(campaign.budget.total) || 0;
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (Number(campaign.budget.spent) / total) * 100));
  }

  protected fillPct(campaign: AdminGrowthCampaign): number {
    const total = Number(campaign.capacity.total) || 0;
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (Number(campaign.capacity.allocated) / total) * 100));
  }

  protected flightLabel(campaign: AdminGrowthCampaign): string {
    const format = (value: string | null): string => (
      value
        ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        : ''
    );
    const start = format(campaign.flight.startAt);
    const end = format(campaign.flight.endAt);
    return `${start || 'No start'} - ${end || 'continuous'}`;
  }

  protected statesLabel(campaign: AdminGrowthCampaign): string {
    return campaign.targetAudience.states.length
      ? campaign.targetAudience.states.join(', ')
      : 'All states';
  }

  protected activeCampaigns(): AdminGrowthCampaign[] {
    return this.activeCampaignList();
  }

  protected eligibleQueue(): CampaignQueueRow[] {
    return this.queue().filter((row) => row.eligible && row.partner);
  }

  protected overridePlacement(): void {
    const campaignId = this.overrideCampaignId();
    const partnerId = this.overridePartnerId();
    const reason = this.overrideReason().trim();
    if (!campaignId || !partnerId) {
      this.error.set('Choose a campaign and a queued partner.');
      return;
    }
    if (reason.length < 3) {
      this.error.set('Add a reason for the manual placement.');
      return;
    }
    this.busyId.set(campaignId);
    this.error.set(null);
    this.campaignsService.adminOverrideAllocation(campaignId, partnerId, reason).pipe(
      finalize(() => this.busyId.set(null)),
    ).subscribe({
      next: () => {
        this.snack.open('Partner placed manually', 'Close', { duration: 4000 });
        this.overridePartnerId.set('');
        this.overrideReason.set('');
        this.reload();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected reversePlacement(allocation: AdminAllocationRow): void {
    if (this.reversingId()) return;
    this.cancelPanels();
    this.reverseTarget.set(allocation);
    this.reverseReason.set('');
    this.reveal('allocation-action');
  }

  protected cancelReverse(): void {
    this.reverseTarget.set(null);
    this.reverseReason.set('');
  }

  protected submitReverse(): void {
    const target = this.reverseTarget();
    const reason = this.reverseReason().trim();
    if (!target || reason.length < 3) {
      this.snack.open('Add a short reason before reversing.', 'Close', { duration: 3000 });
      return;
    }
    this.reversingId.set(target.id);
    this.error.set(null);
    this.campaignsService.adminReverseAllocation(target.id, reason).pipe(
      finalize(() => this.reversingId.set(null)),
    ).subscribe({
      next: () => {
        this.snack.open('Allocation reversed and partner returned to the queue', 'Close', { duration: 4000 });
        this.cancelReverse();
        this.reload();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected activate(campaign: AdminGrowthCampaign): void {
    this.act(campaign.id, this.campaignsService.adminActivate(campaign.id), 'Campaign activated');
  }

  protected pause(campaign: AdminGrowthCampaign): void {
    this.act(campaign.id, this.campaignsService.adminPause(campaign.id), 'Campaign paused');
  }

  protected resume(campaign: AdminGrowthCampaign): void {
    this.act(campaign.id, this.campaignsService.adminResume(campaign.id), 'Campaign resumed');
  }

  protected runAll(): void {
    this.run(undefined);
  }

  protected runOne(campaign: AdminGrowthCampaign): void {
    this.run(campaign.id);
  }

  protected startReject(campaign: AdminGrowthCampaign): void {
    this.cancelReverse();
    this.endTarget.set(null);
    this.rejectTarget.set(campaign);
    this.rejectReason.set('');
    this.reveal('campaign-action');
  }

  protected submitReject(): void {
    const target = this.rejectTarget();
    if (!target || this.rejectReason().trim().length < 3) return;
    this.busyId.set(target.id);
    this.error.set(null);
    this.campaignsService.adminReject(target.id, this.rejectReason().trim()).pipe(
      finalize(() => this.busyId.set(null)),
    ).subscribe({
      next: () => {
        this.snack.open('Campaign rejected and budget returned', 'Close', { duration: 4000 });
        this.cancelPanels();
        this.reload();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected startEnd(campaign: AdminGrowthCampaign): void {
    this.cancelReverse();
    this.rejectTarget.set(null);
    this.endTarget.set(campaign);
    this.spentAmount.set(Number(campaign.budget.spent) || 0);
    this.endNote.set('');
    this.reveal('campaign-action');
  }

  protected refundPreview(campaign: AdminGrowthCampaign): number {
    const unrefunded = Math.max(Number(campaign.budget.total) - Number(campaign.budget.refunded || 0), 0);
    return Math.max(unrefunded - Number(this.spentAmount() || 0), 0);
  }

  protected submitEnd(): void {
    const target = this.endTarget();
    if (!target) return;
    const spent = Number(this.spentAmount());
    const maxSpend = Math.max(Number(target.budget.total) - Number(target.budget.refunded || 0), 0);
    if (!Number.isFinite(spent) || spent < 0 || spent > maxSpend) {
      this.error.set('Spent amount cannot exceed the unrefunded campaign budget.');
      return;
    }
    this.busyId.set(target.id);
    this.error.set(null);
    this.campaignsService.adminEnd(target.id, spent, this.endNote().trim() || undefined).pipe(
      finalize(() => this.busyId.set(null)),
    ).subscribe({
      next: () => {
        this.snack.open('Campaign ended and unspent budget returned', 'Close', { duration: 4000 });
        this.cancelPanels();
        this.reload();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected cancelPanels(): void {
    this.rejectTarget.set(null);
    this.rejectReason.set('');
    this.endTarget.set(null);
    this.spentAmount.set(0);
    this.endNote.set('');
  }

  private reveal(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 0);
  }

  private run(campaignId?: string): void {
    this.allocating.set(true);
    this.error.set(null);
    this.campaignsService.adminAllocate(campaignId, 20).pipe(
      finalize(() => this.allocating.set(false)),
    ).subscribe({
      next: (response) => {
        const count = response.data.allocated.length;
        this.snack.open(`Allocated ${count} partner${count === 1 ? '' : 's'}`, 'Close', { duration: 4000 });
        this.reload();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private act(campaignId: string, request: ReturnType<CampaignsService['adminActivate']>, message: string): void {
    this.busyId.set(campaignId);
    this.error.set(null);
    request.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.snack.open(message, 'Close', { duration: 3000 });
        this.reload();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private loadCampaigns(page = this.campaignPage()): void {
    this.campaignPage.set(page);
    this.loading.set(true);
    this.campaignsService.adminList({
      status: this.status() || undefined,
      page,
      limit: 25,
    }).pipe(
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (response) => {
        const meta = response.meta ?? null;
        this.campaignMeta.set(meta);
        const items = response.data ?? [];
        if (items.length === 0 && meta?.pages && page > meta.pages) {
          this.loadCampaigns(meta.pages);
          return;
        }
        this.campaigns.set(items);
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private loadActiveCampaigns(): void {
    this.campaignsService.adminList({ status: 'Active', limit: 100 }).subscribe({
      next: (response) => this.activeCampaignList.set(response.data ?? []),
      error: () => this.activeCampaignList.set([]),
    });
  }

  private loadQueue(): void {
    this.queueLoading.set(true);
    this.campaignsService.adminQueue().pipe(
      finalize(() => this.queueLoading.set(false)),
    ).subscribe({
      next: (response) => this.queue.set(response.data),
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private loadAllocations(): void {
    this.allocationsLoading.set(true);
    this.campaignsService.adminAllocations('active').pipe(
      finalize(() => this.allocationsLoading.set(false)),
    ).subscribe({
      next: (response) => this.allocations.set(response.data ?? []),
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private loadAttribution(): void {
    this.attributionLoading.set(true);
    this.campaignsService.adminAttribution().pipe(
      finalize(() => this.attributionLoading.set(false)),
    ).subscribe({
      next: (response) => this.attribution.set(response.data ?? []),
      // Attribution is a reporting aid - never block the operational desk.
      error: () => this.attribution.set([]),
    });
  }
}
