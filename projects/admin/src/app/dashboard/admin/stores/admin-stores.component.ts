import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { environment } from '../../../../environments/environment';
import { AdminStoreService } from '../../../core/store-admin/admin-store.service';
import {
  AdminStoreDetail,
  AdminStoreSummary,
} from '../../../core/store-admin/admin-store.models';
import { ApiError, userError } from '../../../core/http/api-error';
import { UiFeedbackService } from '../../../core/ui/ui-feedback.service';

const PAGE_SIZE = 12;
type StatusFilter = 'all' | AdminStoreSummary['status'];

interface StatusTarget {
  store: AdminStoreSummary;
  status: AdminStoreSummary['status'];
}

interface HealthIssue {
  label: string;
  tone: 'warn' | 'bad';
}

/**
 * Store operations desk. The directory stays scannable while the selected
 * store opens into its catalogue, recent orders and publishing controls.
 * Status changes are explicit; suspensions require a reason. All changes
 * are persisted and audited by the API.
 */
@Component({
  selector: 'async-admin-stores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './admin-stores.component.html',
  styleUrls: ['./admin-stores.component.scss'],
})
export class AdminStoresComponent implements OnInit {
  private readonly storeApi = inject(AdminStoreService);
  private readonly ui = inject(UiFeedbackService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly storeUrl = environment.storeUrl;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly stores = signal<AdminStoreSummary[]>([]);

  protected readonly statusFilter = signal<StatusFilter>('all');
  protected readonly searchText = signal('');
  protected readonly query = signal('');
  protected readonly page = signal(1);

  protected readonly selectedStoreId = signal<string | null>(null);
  protected readonly detail = signal<AdminStoreDetail | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly detailError = signal<string | null>(null);

  protected readonly busyId = signal<string | null>(null);
  protected readonly statusTarget = signal<StatusTarget | null>(null);
  protected readonly statusReason = signal('');
  protected readonly actionError = signal<string | null>(null);

  protected readonly statusFilters: ReadonlyArray<{ label: string; value: StatusFilter }> = [
    { label: 'All', value: 'all' },
    { label: 'Live', value: 'published' },
    { label: 'Draft', value: 'draft' },
    { label: 'Suspended', value: 'suspended' },
  ];

  protected readonly counts = computed(() => {
    const all = this.stores();
    return {
      total: all.length,
      published: all.filter((store) => store.status === 'published').length,
      draft: all.filter((store) => store.status === 'draft').length,
      suspended: all.filter((store) => store.status === 'suspended').length,
      listings: all.reduce((sum, store) => sum + Number(store.publishedCount || 0), 0),
      stock: all.reduce((sum, store) => sum + Number(store.stockUnits || 0), 0),
      orders: all.reduce((sum, store) => sum + Number(store.orderCount || 0), 0),
    };
  });

  protected readonly attentionStores = computed(() => this.stores().filter((store) => (
    store.status === 'published' && (store.publishedCount === 0 || store.stockUnits === 0)
  )));

  protected readonly attentionNames = computed(() => {
    const names = this.attentionStores().map((store) => store.name);
    if (names.length <= 3) return names.join(', ');
    return `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
  });

  protected readonly filteredStores = computed(() => {
    let rows = [...this.stores()];
    const status = this.statusFilter();
    if (status !== 'all') rows = rows.filter((store) => store.status === status);

    const query = this.query().trim().toLowerCase();
    if (query) {
      rows = rows.filter((store) => [
        store.name,
        store.slug,
        store.tagline,
        store.partner?.name,
        store.partner?.username,
        store.partner?.email,
      ].filter(Boolean).join(' ').toLowerCase().includes(query));
    }
    return rows;
  });

  protected readonly pageCount = computed(
    () => Math.max(1, Math.ceil(this.filteredStores().length / PAGE_SIZE)),
  );

  protected readonly effectivePage = computed(
    () => Math.min(Math.max(this.page(), 1), this.pageCount()),
  );

  protected readonly pagedStores = computed(() => {
    const start = (this.effectivePage() - 1) * PAGE_SIZE;
    return this.filteredStores().slice(start, start + PAGE_SIZE);
  });

  protected readonly pageStart = computed(
    () => (this.filteredStores().length === 0 ? 0 : (this.effectivePage() - 1) * PAGE_SIZE + 1),
  );

  protected readonly pageEnd = computed(
    () => Math.min(this.effectivePage() * PAGE_SIZE, this.filteredStores().length),
  );

  protected readonly selectedStore = computed(() => {
    const id = this.selectedStoreId();
    if (!id) return null;
    return this.stores().find((store) => store.id === id)
      ?? this.detail()?.store
      ?? null;
  });

  protected readonly hasFilters = computed(
    () => this.searchText().trim() !== ''
      || this.statusFilter() !== 'all',
  );

  protected readonly refreshing = computed(
    () => this.loading() || this.detailLoading() || !!this.busyId(),
  );

  private storesRequest = 0;
  private detailRequest = 0;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) clearTimeout(this.searchTimer);
    });
  }

  ngOnInit(): void {
    this.loadStores();
  }

  protected loadStores(): void {
    const request = ++this.storesRequest;
    this.loading.set(true);
    this.error.set(null);
    this.cancelStatusAction();
    this.actionError.set(null);
    this.storeApi
      .stores({ limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (request !== this.storesRequest) return;
          const items = response.data ?? [];
          this.stores.set(items);
          this.loading.set(false);

          const current = this.selectedStoreId();
          const visible = current
            ? this.pagedStores().some((store) => store.id === current)
            : false;
          if (current && visible) this.loadDetail(current);
          else this.ensureSelection();
        },
        error: (err: ApiError) => {
          if (request !== this.storesRequest) return;
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected loadDetail(storeId: string): void {
    const request = ++this.detailRequest;
    this.detailLoading.set(true);
    this.detailError.set(null);
    if (this.detail()?.store.id !== storeId) this.detail.set(null);
    this.storeApi
      .store(storeId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (request !== this.detailRequest) return;
          this.detail.set(response.data ?? null);
          this.detailLoading.set(false);
        },
        error: (err: ApiError) => {
          if (request !== this.detailRequest) return;
          this.detailError.set(userError(err));
          this.detailLoading.set(false);
        },
      });
  }

  protected selectStore(store: AdminStoreSummary, reveal = true): void {
    if (this.busyId()) return;
    if (this.selectedStoreId() === store.id && this.detail()?.store.id === store.id) {
      if (reveal && this.isNarrow()) this.scrollTo('store-detail');
      return;
    }
    this.selectedStoreId.set(store.id);
    this.cancelStatusAction();
    this.actionError.set(null);
    this.loadDetail(store.id);
    if (reveal && this.isNarrow()) this.scrollTo('store-detail');
  }

  protected clearStoreSelection(): void {
    this.selectedStoreId.set(null);
    this.detail.set(null);
    this.cancelStatusAction();
    if (this.isNarrow()) this.scrollTo('stores-list');
  }

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchText.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.query.set(value.trim());
      this.page.set(1);
      this.cancelStatusAction();
      this.ensureSelection();
    }, 250);
  }

  protected clearSearch(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.query.set('');
    this.page.set(1);
    this.ensureSelection();
  }

  protected setStatusFilter(status: StatusFilter): void {
    if (this.statusFilter() === status) return;
    this.statusFilter.set(status);
    this.page.set(1);
    this.cancelStatusAction();
    this.ensureSelection();
  }

  protected clearFilters(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.query.set('');
    this.statusFilter.set('all');
    this.page.set(1);
    this.cancelStatusAction();
    this.ensureSelection();
  }

  protected showLive(): void {
    this.setStatusFilter('published');
    this.scrollTo('stores-list');
  }

  protected pageBy(direction: 1 | -1): void {
    const next = this.effectivePage() + direction;
    if (next < 1 || next > this.pageCount()) return;
    this.page.set(next);
    this.cancelStatusAction();
    this.ensureSelection();
    this.scrollTo('stores-list');
  }

  protected countsFor(status: StatusFilter): number {
    if (status === 'published') return this.counts().published;
    if (status === 'draft') return this.counts().draft;
    if (status === 'suspended') return this.counts().suspended;
    return this.counts().total;
  }

  protected startStatus(store: AdminStoreSummary, status: AdminStoreSummary['status']): void {
    if (this.busyId()) return;
    this.statusTarget.set({ store, status });
    this.statusReason.set('');
    this.actionError.set(null);
    this.scrollTo('store-action');
  }

  protected cancelStatusAction(): void {
    this.statusTarget.set(null);
    this.statusReason.set('');
  }

  protected confirmStatus(): void {
    const target = this.statusTarget();
    if (!target || this.busyId()) return;
    const reason = this.statusReason().trim();
    if (target.status === 'suspended' && reason.length < 3) {
      this.ui.info('Add a short reason before suspending a store.');
      return;
    }
    this.busyId.set(target.store.id);
    this.actionError.set(null);
    this.storeApi
      .setStatus(target.store.id, target.status, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busyId.set(null)),
      )
      .subscribe({
        next: () => {
          this.ui.success(this.statusSuccess(target));
          this.cancelStatusAction();
          this.loadStores();
        },
        error: (err: ApiError) => {
          const message = userError(err);
          this.actionError.set(message);
          this.ui.error(message);
        },
      });
  }

  protected statusLabel(status: AdminStoreSummary['status']): string {
    return status === 'published' ? 'Live' : status === 'suspended' ? 'Suspended' : 'Draft';
  }

  protected statusPillClass(status: AdminStoreSummary['status']): string {
    if (status === 'published') return 'status-pill is-live';
    if (status === 'suspended') return 'status-pill is-bad';
    return 'status-pill';
  }

  protected statusIcon(status: AdminStoreSummary['status']): string {
    if (status === 'published') return 'public';
    if (status === 'suspended') return 'block';
    return 'edit_note';
  }

  protected statusActionLabel(target: StatusTarget): string {
    if (target.status === 'published') return 'Publish store';
    if (target.status === 'suspended') return 'Suspend store';
    return target.store.status === 'suspended' ? 'Move to draft' : 'Unpublish store';
  }

  protected statusConfirmLabel(target: StatusTarget): string {
    if (target.status === 'published') return 'Publish store';
    if (target.status === 'suspended') return 'Suspend store';
    return target.store.status === 'suspended' ? 'Move to draft' : 'Unpublish store';
  }

  protected statusActionCopy(target: StatusTarget): string {
    if (target.status === 'published') {
      return 'The storefront becomes visible to shoppers and its published listings can be purchased.';
    }
    if (target.status === 'suspended') {
      return 'The storefront is taken offline. The owner sees this reason and can fix the issue before review.';
    }
    if (target.store.status === 'suspended') {
      return 'The store stays offline and the suspension reason is cleared. It can be published again after review.';
    }
    return 'The storefront goes offline and stops accepting orders. Nothing is deleted; it can be published again.';
  }

  protected statusSuccess(target: StatusTarget): string {
    if (target.status === 'published') return 'Store published and live';
    if (target.status === 'suspended') return 'Store suspended';
    return target.store.status === 'suspended' ? 'Store moved to draft' : 'Store unpublished';
  }

  protected initials(store: AdminStoreSummary): string {
    return (store.name || store.slug || 'S').slice(0, 1).toUpperCase();
  }

  protected healthIssue(store: AdminStoreSummary): HealthIssue | null {
    if (store.status !== 'published') return null;
    if (store.publishedCount === 0) return { label: 'No live listings', tone: 'bad' };
    if (store.stockUnits === 0) return { label: 'Out of stock', tone: 'warn' };
    return null;
  }

  protected listingStatusClass(status: string): string {
    return status === 'published' ? 'status-pill is-live' : 'status-pill';
  }

  protected listingStatusLabel(status: string): string {
    return status === 'published' ? 'Live' : 'Draft';
  }

  protected orderStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending_payment: 'Awaiting payment',
      paid: 'Paid',
      processing: 'Processing',
      shipped: 'Shipped',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
      refunded: 'Refunded',
    };
    return labels[status] ?? status.replace(/_/g, ' ');
  }

  protected orderStatusClass(status: string): string {
    if (status === 'delivered') return 'status-pill is-ok';
    if (status === 'paid' || status === 'processing' || status === 'shipped') return 'status-pill is-info';
    if (status === 'pending_payment') return 'status-pill is-warn';
    if (status === 'cancelled' || status === 'refunded') return 'status-pill is-bad';
    return 'status-pill';
  }

  protected escrowLabel(status: string): string {
    const labels: Record<string, string> = {
      none: 'No escrow',
      held: 'In escrow',
      released: 'Released',
      refunded: 'Refunded',
      cancelled: 'Cancelled',
    };
    return labels[status] ?? status.replace(/_/g, ' ');
  }

  protected openMember(id: string): void {
    void this.router.navigate(['/members', id]);
  }

  protected emptyTitle(): string {
    return this.hasFilters() ? 'No stores match this view' : 'No partner stores yet';
  }

  protected emptyMessage(): string {
    return this.hasFilters()
      ? 'Try a different status or clear the search to see every storefront.'
      : 'Stores appear here when partners open and publish their storefronts.';
  }

  private ensureSelection(): void {
    const rows = this.pagedStores();
    const current = this.selectedStoreId();
    if (current && rows.some((store) => store.id === current)) return;
    if (rows.length > 0 && !this.isNarrow()) {
      this.selectStore(rows[0], false);
      return;
    }
    this.selectedStoreId.set(null);
    this.detail.set(null);
    this.cancelStatusAction();
  }

  private isNarrow(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 1220px)').matches;
  }

  private scrollTo(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }
}
