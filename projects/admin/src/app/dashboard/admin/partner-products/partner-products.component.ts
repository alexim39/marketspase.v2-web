import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Observable } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import {
  AdminProduct,
  AdminProductsService,
  PartnerApprovalStatus,
} from '../products/admin-products.service';
import { ApiError, userError } from '../../../core/http/api-error';

type ReviewFilter = 'pending' | 'approved' | 'rejected' | 'suspended' | 'all';
type ReviewActionKind = 'approve' | 'reject' | 'suspend' | 'delete';

interface ReviewActionTarget {
  kind: ReviewActionKind;
  row: AdminProduct;
}

/**
 * Partner product approval desk. Submissions are reviewed in a master/detail
 * workspace: the list is filtered locally from one server snapshot so the
 * status counts always describe the whole partner catalog. Approval, rejection,
 * suspension and deletion are explicit, confirmed decisions.
 */
@Component({
  selector: 'async-admin-partner-products',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './partner-products.component.html',
  styleUrls: ['./partner-products.component.scss'],
})
export class AdminPartnerProductsComponent implements OnInit {
  private readonly products = inject(AdminProductsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly rows = signal<AdminProduct[]>([]);
  protected readonly busyId = signal<string | null>(null);
  protected readonly statusFilter = signal<ReviewFilter>('pending');
  protected readonly searchText = signal('');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly actionTarget = signal<ReviewActionTarget | null>(null);
  protected readonly actionReason = signal('');

  protected readonly reviewTabs: ReadonlyArray<{ value: ReviewFilter; label: string }> = [
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'suspended', label: 'Suspended' },
    { value: 'all', label: 'All' },
  ];

  protected readonly pendingCount = computed(
    () => this.rows().filter((row) => this.statusOf(row) === 'pending').length,
  );

  protected readonly approvedCount = computed(
    () => this.rows().filter((row) => this.statusOf(row) === 'approved').length,
  );

  protected readonly rejectedCount = computed(
    () => this.rows().filter((row) => this.statusOf(row) === 'rejected').length,
  );

  protected readonly suspendedCount = computed(
    () => this.rows().filter((row) => this.statusOf(row) === 'suspended').length,
  );

  protected readonly filteredRows = computed(() => {
    const term = this.searchText().trim().toLowerCase();
    const filter = this.statusFilter();
    const priority: Record<PartnerApprovalStatus, number> = {
      pending: 0,
      rejected: 1,
      suspended: 2,
      approved: 3,
      draft: 4,
    };

    return this.rows()
      .filter((row) => filter === 'all' || this.statusOf(row) === filter)
      .filter((row) => !term || this.searchTextFor(row).includes(term))
      .sort((a, b) => (
        priority[this.statusOf(a)] - priority[this.statusOf(b)]
        || this.submittedTime(b) - this.submittedTime(a)
      ));
  });

  protected readonly selectedSubmission = computed(() => {
    const id = this.selectedId();
    if (!id) return null;
    return this.filteredRows().find((row) => this.rowId(row) === id) ?? null;
  });

  protected readonly refreshing = computed(() => this.loading() || !!this.busyId());

  private loadRequest = 0;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.error.set(null);
    this.actionError.set(null);
    this.cancelAction();
    this.products
      .partnerSubmissions('all')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.loadRequest) return;
          // Drafts are not submissions yet; the review desk only covers rows
          // that have entered the approval workflow.
          const rows = (res.data ?? []).filter((row) => row.approvalStatus !== 'draft');
          this.rows.set(rows);
          this.loading.set(false);
          this.ensureSelection();
        },
        error: (err: ApiError) => {
          if (request !== this.loadRequest) return;
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected countFor(filter: ReviewFilter): number {
    switch (filter) {
      case 'pending': return this.pendingCount();
      case 'approved': return this.approvedCount();
      case 'rejected': return this.rejectedCount();
      case 'suspended': return this.suspendedCount();
      default: return this.rows().length;
    }
  }

  protected setStatusFilter(value: ReviewFilter): void {
    this.statusFilter.set(value);
    this.cancelAction();
    this.ensureSelection();
  }

  protected onSearch(event: Event): void {
    this.searchText.set((event.target as HTMLInputElement).value);
    this.cancelAction();
    this.ensureSelection();
  }

  protected clearSearch(): void {
    this.searchText.set('');
    this.cancelAction();
    this.ensureSelection();
  }

  protected showAll(): void {
    this.searchText.set('');
    this.statusFilter.set('all');
    this.cancelAction();
    this.ensureSelection();
  }

  protected reviewPending(): void {
    this.searchText.set('');
    this.statusFilter.set('pending');
    this.cancelAction();
    this.ensureSelection();
    this.scrollTo('review-queue');
  }

  protected selectSubmission(row: AdminProduct): void {
    this.cancelAction();
    this.selectedId.set(this.rowId(row));
    this.scrollTo('submission-detail');
  }

  protected clearSelection(): void {
    this.cancelAction();
    this.selectedId.set(null);
  }

  protected listEmptyIcon(): string {
    if (this.searchText().trim()) return 'search_off';
    return this.statusFilter() === 'pending' ? 'task_alt' : 'inbox';
  }

  protected detailEmptyIcon(): string {
    if (!this.rows().length) return 'inventory_2';
    if (this.searchText().trim()) return 'search_off';
    if (!this.filteredRows().length) {
      return this.statusFilter() === 'pending' ? 'task_alt' : 'inbox';
    }
    return 'fact_check';
  }

  protected listEmptyTitle(): string {
    if (this.searchText().trim()) return 'No submissions match your search';
    if (this.statusFilter() === 'pending') return 'No submissions waiting for review';
    if (this.statusFilter() === 'approved') return 'No approved submissions';
    if (this.statusFilter() === 'rejected') return 'No rejected submissions';
    if (this.statusFilter() === 'suspended') return 'No suspended submissions';
    return 'No submissions in this view';
  }

  protected listEmptyMessage(): string {
    if (this.searchText().trim()) return 'Try a different product, supplier or category.';
    if (this.statusFilter() === 'pending') {
      return 'New partner submissions will appear here when they are sent for review.';
    }
    return 'Submissions in this status will appear here.';
  }

  protected detailEmptyTitle(): string {
    if (!this.rows().length) return 'No submissions to review';
    if (this.searchText().trim()) return 'No matching submission';
    if (!this.filteredRows().length) {
      return this.statusFilter() === 'pending' ? 'Review queue is clear' : 'No submissions in this view';
    }
    return 'Select a submission';
  }

  protected detailEmptyMessage(): string {
    if (!this.rows().length) return 'Partner products will appear here once suppliers submit them.';
    if (this.searchText().trim()) return 'Clear the search to see the review queue again.';
    if (!this.filteredRows().length) {
      return this.statusFilter() === 'pending'
        ? 'No pending submissions right now. Approved, rejected and suspended submissions are in the other tabs.'
        : 'Submissions in this status will appear here.';
    }
    return 'Choose a submission from the queue to inspect its supplier, pricing and media.';
  }

  protected startAction(row: AdminProduct, kind: ReviewActionKind): void {
    if (this.busyId()) return;
    if (kind === 'approve' && !this.canApprove(row)) return;
    this.actionTarget.set({ row, kind });
    this.actionReason.set('');
    this.actionError.set(null);
    this.scrollTo('review-action');
  }

  protected cancelAction(): void {
    this.actionTarget.set(null);
    this.actionReason.set('');
  }

  protected confirmAction(): void {
    const target = this.actionTarget();
    if (!target || this.busyId()) return;
    const id = this.rowId(target.row);
    if (!id) {
      this.actionError.set('This submission is missing an identifier. Reload and try again.');
      return;
    }
    const reason = this.actionReason().trim();
    if (target.kind === 'reject' && reason.length < 3) return;

    this.busyId.set(id);
    this.actionError.set(null);
    let request: Observable<{ message?: string }>;
    switch (target.kind) {
      case 'approve':
        request = this.products.approvePartner(id);
        break;
      case 'reject':
        request = this.products.rejectPartner(id, reason);
        break;
      case 'suspend':
        request = this.products.suspendPartner(id);
        break;
      default:
        request = this.products.deleteProduct(id);
    }

    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busyId.set(null)),
      )
      .subscribe({
        next: (response) => {
          const name = target.row.name ?? 'Product';
          this.notice.set(response.message ?? this.actionSuccessFallback(target, name));
          this.cancelAction();
          this.load();
        },
        error: (err: ApiError) => {
          this.actionError.set(userError(err));
        },
      });
  }

  protected actionTone(kind: ReviewActionKind): 'primary' | 'warn' | 'danger' {
    if (kind === 'approve') return 'primary';
    if (kind === 'suspend') return 'warn';
    return 'danger';
  }

  protected actionIcon(target: ReviewActionTarget): string {
    switch (target.kind) {
      case 'approve': return 'check_circle';
      case 'reject': return 'cancel';
      case 'suspend': return 'pause_circle';
      default: return 'delete_forever';
    }
  }

  protected actionTitle(target: ReviewActionTarget): string {
    if (target.kind === 'approve') {
      return this.statusOf(target.row) === 'suspended' ? 'Restore to catalog' : 'Approve product';
    }
    if (target.kind === 'reject') return 'Reject submission';
    if (target.kind === 'suspend') return 'Suspend product';
    return 'Delete product';
  }

  protected actionCopy(target: ReviewActionTarget): string {
    const row = target.row;
    if (target.kind === 'approve') {
      if (this.statusOf(row) === 'suspended') {
        return 'Restore this suspended submission to the catalog. It returns to approved status with the current supplier, pricing and media; paused store listings may need to be republished by their owners.';
      }
      const media = this.mediaCount(row);
      return `Publish this submission to the catalog. The supplier receives ${this.money(row.supplierNetPrice)} per unit, resellers pay ${this.money(row.price)} and the retail price is ${this.money(row.retailPrice)}. Pricing is ${this.pricingLabel(row).toLowerCase()} and ${media} media file${media === 1 ? '' : 's'} are attached.`;
    }
    if (target.kind === 'reject') {
      return 'Send this submission back to the partner. It returns to draft so the supplier can fix the issue and resubmit. Add a clear reason below.';
    }
    if (target.kind === 'suspend') {
      return 'Remove this product from the catalog and pause published partner listings. The submission stays here for review.';
    }
    return 'Store listings and available stock will be removed. If order history exists, the product is archived and its media is kept. Active orders or partner-held stock block deletion.';
  }

  protected actionConfirmLabel(target: ReviewActionTarget): string {
    if (target.kind === 'approve') {
      return this.statusOf(target.row) === 'suspended' ? 'Restore product' : 'Approve product';
    }
    if (target.kind === 'reject') return 'Reject submission';
    if (target.kind === 'suspend') return 'Suspend product';
    return 'Delete product';
  }

  protected actionBusyLabel(target: ReviewActionTarget): string {
    switch (target.kind) {
      case 'approve': return this.statusOf(target.row) === 'suspended' ? 'Restoring…' : 'Approving…';
      case 'reject': return 'Rejecting…';
      case 'suspend': return 'Suspending…';
      default: return 'Deleting…';
    }
  }

  protected canApprove(row: AdminProduct): boolean {
    return this.mediaCount(row) > 0 && this.pricingReady(row);
  }

  protected approvalBlockReason(row: AdminProduct): string {
    if (this.mediaCount(row) === 0) return 'Add at least one image or video before approval.';
    if (!this.pricingReady(row)) return this.pricingGateReason(row);
    return 'Ready for approval.';
  }

  protected pricingReady(row: AdminProduct): boolean {
    return row.supplierPricing?.['canPublish'] === true;
  }

  protected pricingGateReason(row: AdminProduct): string {
    if (!row.supplierPricing) return 'Pricing has not been calculated.';
    const reasons = row.supplierPricing['reasons'];
    if (Array.isArray(reasons) && reasons[0]) return String(reasons[0]);
    return 'Pricing must clear the approval gate.';
  }

  protected pricingTone(row: AdminProduct): string {
    return String(row.supplierPricing?.['status'] ?? 'missing');
  }

  protected pricingLabel(row: AdminProduct): string {
    switch (row.supplierPricing?.['status']) {
      case 'healthy': return 'Healthy';
      case 'thin': return 'Thin margin';
      case 'blocked': return 'Blocked';
      case 'incomplete': return 'Incomplete';
      default: return 'Not calculated';
    }
  }

  protected pricingHint(row: AdminProduct): string {
    const notes = this.pricingNotes(row);
    if (notes.length) return notes[0];
    if (!row.supplierPricing) return 'Pricing has not been calculated.';
    return 'Pricing clears the approval gate.';
  }

  protected pricingNotes(row: AdminProduct): string[] {
    const pricing = row.supplierPricing;
    if (!pricing) return ['Pricing has not been calculated.'];
    const notes: string[] = [];
    for (const key of ['warnings', 'reasons']) {
      const values = pricing[key];
      if (Array.isArray(values)) {
        for (const value of values) {
          const text = String(value ?? '').trim();
          if (text) notes.push(text);
        }
      }
    }
    return Array.from(new Set(notes)).slice(0, 4);
  }

  protected numberField(row: AdminProduct, key: string): number | null {
    const value = Number(row.supplierPricing?.[key]);
    return Number.isFinite(value) ? value : null;
  }

  protected percent(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return `${(Number(value) * 100).toFixed(1)}%`;
  }

  protected statusOf(row: AdminProduct): PartnerApprovalStatus {
    return row.approvalStatus ?? 'approved';
  }

  protected statusTone(row: AdminProduct): string {
    const status = this.statusOf(row);
    if (status === 'approved') return 'ok';
    if (status === 'pending') return 'warn';
    if (status === 'rejected') return 'bad';
    return 'neutral';
  }

  protected statusLabel(row: AdminProduct): string {
    const status = this.statusOf(row);
    if (status === 'pending') return 'Pending review';
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  protected supplierLocation(row: AdminProduct): string {
    const location = row.location;
    const value = [location?.city, location?.state, location?.country].filter(Boolean).join(', ');
    return value || 'Location not supplied';
  }

  protected stockLabel(row: AdminProduct): string {
    if (row.stock === null || row.stock === undefined) return 'Unlimited stock';
    return row.stock > 0 ? `${row.stock} in stock` : 'Out of stock';
  }

  protected mediaCount(row: AdminProduct): number {
    return (row.media?.length ?? 0) || this.legacyMediaCount(row);
  }

  protected cover(row: AdminProduct): string {
    const first = [...(row.media ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
    if (first) return first.type === 'video' ? (first.thumbnailUrl || row.img || '') : first.url;
    return row.img ?? '';
  }

  protected legacyMediaCount(row: AdminProduct): number {
    return [row.img, ...(row.gallery ?? [])].filter(Boolean).length;
  }

  protected money(value: number | undefined | null): string {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '—';
    return `₦${value.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }

  protected rowId(row: AdminProduct): string {
    return String(row._id ?? row.id ?? '');
  }

  private actionSuccessFallback(target: ReviewActionTarget, name: string): string {
    if (target.kind === 'approve') {
      return this.statusOf(target.row) === 'suspended'
        ? `${name} restored to the catalog.`
        : `${name} approved and published.`;
    }
    if (target.kind === 'reject') return `${name} returned to the partner.`;
    if (target.kind === 'suspend') return `${name} suspended.`;
    return `${name} deleted.`;
  }

  private searchTextFor(row: AdminProduct): string {
    return [
      row.name,
      row.supplierName,
      row.category,
      row.sku,
      row.shortDesc,
      row.location?.area,
      row.location?.city,
      row.location?.state,
      row.location?.country,
    ].filter(Boolean).join(' ').toLowerCase();
  }

  private submittedTime(row: AdminProduct): number {
    if (!row.submittedAt) return 0;
    const time = new Date(row.submittedAt).getTime();
    return Number.isFinite(time) ? time : 0;
  }

  private ensureSelection(): void {
    const visible = this.filteredRows();
    const current = this.selectedId();
    if (current && visible.some((row) => this.rowId(row) === current)) return;
    this.selectedId.set(visible.length ? this.rowId(visible[0]) : null);
  }

  private scrollTo(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 0);
  }
}
