import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AdminOrderService, OrderRow } from './admin-order.service';
import { ApiError, userError } from '../../../core/http/api-error';

type QueueFilter = 'Pending' | 'Fulfilled' | 'Cancelled' | 'All';
type OrderActionKind = 'fulfill' | 'cancel';

interface OrderActionTarget {
  kind: OrderActionKind;
  row: OrderRow;
}

interface TimelineEvent {
  label: string;
  at: string;
  tone: 'ok' | 'info' | 'bad';
}

/**
 * Product-order fulfillment desk. Money is already debited when an order lands
 * here: fulfill it (ship) or cancel with a full refund. The queue is server
 * paginated; summary counts are fetched globally so tabs never lie.
 */
@Component({
  selector: 'async-admin-orders',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './admin-orders.component.html',
  styleUrls: ['./admin-orders.component.scss'],
})
export class AdminOrdersComponent implements OnInit {
  private readonly admin = inject(AdminOrderService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actingId = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly rows = signal<OrderRow[]>([]);
  protected readonly total = signal(0);
  protected readonly pendingCount = signal(0);
  protected readonly fulfilledCount = signal(0);
  protected readonly cancelledCount = signal(0);
  protected readonly filter = signal<QueueFilter>('Pending');
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly actionTarget = signal<OrderActionTarget | null>(null);

  protected readonly filters: ReadonlyArray<{ value: QueueFilter; label: string }> = [
    { value: 'Pending', label: 'Pending' },
    { value: 'Fulfilled', label: 'Fulfilled' },
    { value: 'Cancelled', label: 'Cancelled' },
    { value: 'All', label: 'All' },
  ];

  protected readonly totalCount = computed(
    () => this.pendingCount() + this.fulfilledCount() + this.cancelledCount(),
  );

  protected readonly selectedOrder = computed(() => {
    const id = this.selectedId();
    if (!id) return null;
    return this.rows().find((row) => row._id === id) ?? null;
  });

  protected readonly refreshing = computed(() => this.loading() || !!this.actingId());

  private loadRequest = 0;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loadWithCounts();
  }

  protected setFilter(value: QueueFilter): void {
    if (this.filter() === value) return;
    this.filter.set(value);
    this.pageIndex.set(0);
    this.cancelAction();
    this.loadQueue();
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.cancelAction();
    this.loadQueue();
  }

  protected countFor(filter: QueueFilter): number {
    switch (filter) {
      case 'Pending': return this.pendingCount();
      case 'Fulfilled': return this.fulfilledCount();
      case 'Cancelled': return this.cancelledCount();
      default: return this.totalCount();
    }
  }

  protected reviewPending(): void {
    this.filter.set('Pending');
    this.pageIndex.set(0);
    this.cancelAction();
    this.loadQueue();
    this.scrollTo('order-queue');
  }

  protected showAllOrders(): void {
    this.filter.set('All');
    this.pageIndex.set(0);
    this.cancelAction();
    this.loadQueue();
  }

  protected selectOrder(row: OrderRow): void {
    this.cancelAction();
    this.selectedId.set(row._id);
    this.scrollTo('order-detail');
  }

  protected clearSelection(): void {
    this.cancelAction();
    this.selectedId.set(null);
  }

  protected startAction(row: OrderRow, kind: OrderActionKind): void {
    if (this.actingId()) return;
    if (kind === 'fulfill' && !this.canFulfill(row)) return;
    if (kind === 'cancel' && !this.canCancel(row)) return;
    this.actionTarget.set({ row, kind });
    this.actionError.set(null);
    this.scrollTo('order-action');
  }

  protected cancelAction(): void {
    this.actionTarget.set(null);
  }

  protected confirmAction(): void {
    const target = this.actionTarget();
    if (!target || this.actingId()) return;
    this.actingId.set(target.row._id);
    this.actionError.set(null);
    this.admin
      .decide(target.row._id, target.kind === 'fulfill' ? 'Fulfilled' : 'Cancelled')
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.actingId.set(null)),
      )
      .subscribe({
        next: (res: any) => {
          const commission = res?.commission;
          const escrow = res?.data?.escrow;
          this.cancelAction();
          if (commission?.error) {
            this.actionError.set('Order updated, but product commission release failed. Check the compensation console.');
            this.loadWithCounts({ preserveActionError: true });
            return;
          }
          if (target.kind === 'fulfill' && escrow?.status === 'held') {
            const when = escrow.releaseAt
              ? ` until ${new Date(escrow.releaseAt).toLocaleDateString()}`
              : '';
            this.notice.set(`Order fulfilled — supplier payout held${when} for buyer protection.`);
          } else if (target.kind === 'fulfill' && Number(commission?.released) > 0) {
            this.notice.set(
              `Order fulfilled — ${commission.released} commission ${commission.released === 1 ? 'entry' : 'entries'} released.`,
            );
          } else {
            this.notice.set(
              target.kind === 'fulfill'
                ? 'Order fulfilled — buyer notified.'
                : 'Order cancelled — full refund issued, buyer notified.',
            );
          }
          this.loadWithCounts();
        },
        error: (err: ApiError) => {
          this.actionError.set(userError(err));
        },
      });
  }

  protected canFulfill(row: OrderRow): boolean {
    return row.orderStatus === 'Pending';
  }

  protected canCancel(row: OrderRow): boolean {
    return row.orderStatus === 'Pending'
      || (row.orderStatus === 'Fulfilled' && row.supplierType === 'partner' && row.escrow?.status === 'held');
  }

  protected actionTone(kind: OrderActionKind): 'primary' | 'danger' {
    return kind === 'fulfill' ? 'primary' : 'danger';
  }

  protected actionIcon(kind: OrderActionKind): string {
    return kind === 'fulfill' ? 'local_shipping' : 'undo';
  }

  protected actionTitle(kind: OrderActionKind): string {
    return kind === 'fulfill' ? 'Fulfill order' : 'Cancel & refund';
  }

  protected actionCopy(target: OrderActionTarget): string {
    const row = target.row;
    if (target.kind === 'fulfill') {
      return `Mark this paid order as fulfilled and notify the buyer. Order total ${this.money(row.totalCost)}. Any supplier payout or commission is processed under the order's escrow rules.`;
    }
    if (row.orderStatus === 'Fulfilled' && row.escrow?.status === 'held') {
      return `Cancel this fulfilled order and refund ${this.money(row.totalCost)} to the buyer in full. The supplier escrow is returned and the buyer is notified.`;
    }
    return `Cancel this paid order and refund ${this.money(row.totalCost)} to the buyer in full. The buyer is notified and stock is restored where applicable.`;
  }

  protected actionConfirmLabel(kind: OrderActionKind): string {
    return kind === 'fulfill' ? 'Fulfill order' : 'Cancel + refund';
  }

  protected actionBusyLabel(kind: OrderActionKind): string {
    return kind === 'fulfill' ? 'Fulfilling…' : 'Refunding…';
  }

  protected itemSummary(row: OrderRow): string {
    const items = row.products ?? [];
    if (items.length === 0) return 'No items';
    const first = items[0];
    const name = first?.product?.name ?? 'Item';
    const qty = first?.quantity ?? 1;
    const head = `${qty}× ${name}`;
    return items.length > 1 ? `${head} +${items.length - 1} more` : head;
  }

  protected units(row: OrderRow): number {
    return (row.products ?? []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  }

  protected lineTotal(item: OrderRow['products'][number]): number {
    const unit = Number(item.price ?? item.product?.price ?? 0);
    return unit * Number(item.quantity || 0);
  }

  protected ageInQueue(row: OrderRow): string {
    const ms = Date.now() - new Date(row.createdAt ?? 0).getTime();
    if (Number.isNaN(ms) || ms < 0) return '—';
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return 'just now';
    const units: Array<[string, number]> = [['y', 525600], ['mo', 43200], ['w', 10080], ['d', 1440], ['h', 60], ['m', 1]];
    const parts: string[] = [];
    let rest = minutes;
    for (const [label, size] of units) {
      const n = Math.floor(rest / size);
      if (n > 0) {
        parts.push(`${n}${label}`);
        rest -= n * size;
      }
      if (parts.length === 2) break;
    }
    return parts.join(' ');
  }

  protected decisionDate(row: OrderRow): string | null {
    return row.fulfilledAt ?? row.cancelledAt ?? row.decidedAt ?? null;
  }

  protected queueTiming(row: OrderRow): string {
    if (row.orderStatus === 'Pending') return `${this.ageInQueue(row)} in queue`;
    const at = this.decisionDate(row);
    if (!at) return row.orderStatus;
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return row.orderStatus;
    return `${row.orderStatus} ${date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }

  protected statusTone(row: OrderRow): string {
    switch (String(row.orderStatus ?? '').toLowerCase()) {
      case 'fulfilled': return 'ok';
      case 'pending': return 'warn';
      case 'cancelled': return 'bad';
      default: return 'neutral';
    }
  }

  protected escrowTone(status: string | undefined): string {
    switch (status) {
      case 'held': return 'warn';
      case 'released': return 'ok';
      case 'refunded': return 'bad';
      default: return 'neutral';
    }
  }

  protected escrowLabel(row: OrderRow): string {
    switch (row.escrow?.status) {
      case 'held': return 'Held';
      case 'released': return 'Released';
      case 'refunded': return 'Refunded';
      default: return 'None';
    }
  }

  protected isResale(row: OrderRow): boolean {
    return row.saleMode === 'resale' || row.saleMode === 'mixed';
  }

  protected orderTimeline(row: OrderRow): TimelineEvent[] {
    const events: TimelineEvent[] = [];
    if (row.createdAt) events.push({ label: 'Order placed', at: row.createdAt, tone: 'info' });
    if (row.orderStatus === 'Fulfilled') {
      const at = row.fulfilledAt ?? row.decidedAt;
      if (at) events.push({ label: 'Fulfilled', at, tone: 'ok' });
    } else if (row.orderStatus === 'Cancelled') {
      const at = row.cancelledAt ?? row.decidedAt;
      if (at) events.push({ label: 'Cancelled and refunded', at, tone: 'bad' });
    }
    if (row.storeReceivedAt) {
      events.push({ label: 'Store received the order', at: row.storeReceivedAt, tone: 'info' });
    }
    return events;
  }

  protected listEmptyIcon(): string {
    if (this.totalCount() === 0) return 'receipt_long';
    return this.filter() === 'Pending' ? 'task_alt' : 'inbox';
  }

  protected listEmptyTitle(): string {
    if (this.totalCount() === 0) return 'No product orders yet';
    if (this.filter() === 'Pending') return 'No orders waiting for fulfillment';
    if (this.filter() === 'Fulfilled') return 'No fulfilled orders';
    if (this.filter() === 'Cancelled') return 'No cancelled orders';
    return 'No orders in this view';
  }

  protected listEmptyMessage(): string {
    if (this.totalCount() === 0) return 'New paid product orders will appear here for fulfillment.';
    if (this.filter() === 'Pending') return 'Paid product orders will appear here when they are ready to ship.';
    return 'Orders in this status will appear here.';
  }

  protected detailEmptyIcon(): string {
    if (this.totalCount() === 0) return 'receipt_long';
    if (this.filter() === 'Pending' && this.pendingCount() === 0) return 'task_alt';
    return 'receipt_long';
  }

  protected detailEmptyTitle(): string {
    if (this.totalCount() === 0) return 'No orders to review';
    if (this.filter() === 'Pending' && this.pendingCount() === 0) return 'Fulfillment queue is clear';
    if (!this.rows().length) return 'No orders in this view';
    return 'Select an order';
  }

  protected detailEmptyMessage(): string {
    if (this.totalCount() === 0) return 'Paid product orders will appear here once members complete checkout.';
    if (this.filter() === 'Pending' && this.pendingCount() === 0) {
      return 'No paid orders are waiting to ship. Fulfilled and cancelled orders are in the other tabs.';
    }
    if (!this.rows().length) return 'Move to another status to see orders.';
    return 'Choose an order from the queue to inspect items, shipping, payment and available actions.';
  }

  protected money(value: number | null | undefined): string {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
    return `₦${value.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }

  private loadWithCounts(options: { preserveActionError?: boolean } = {}): void {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.error.set(null);
    if (!options.preserveActionError) this.actionError.set(null);
    this.cancelAction();

    const count$ = (status: QueueFilter) => this.admin.queue(status, 0, 1).pipe(
      catchError(() => of({ data: [] as OrderRow[], meta: { total: 0 } })),
    );

    forkJoin({
      queue: this.admin.queue(this.filter(), this.pageIndex() * this.pageSize(), this.pageSize()),
      pending: count$('Pending'),
      fulfilled: count$('Fulfilled'),
      cancelled: count$('Cancelled'),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.loadRequest) return;
          this.rows.set(res.queue.data ?? []);
          this.total.set(res.queue.meta?.total ?? 0);
          this.pendingCount.set(res.pending.meta?.total ?? 0);
          this.fulfilledCount.set(res.fulfilled.meta?.total ?? 0);
          this.cancelledCount.set(res.cancelled.meta?.total ?? 0);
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

  private loadQueue(): void {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.error.set(null);
    this.actionError.set(null);
    this.cancelAction();
    this.rows.set([]);
    this.total.set(0);
    this.selectedId.set(null);
    this.admin
      .queue(this.filter(), this.pageIndex() * this.pageSize(), this.pageSize())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.loadRequest) return;
          this.rows.set(res.data ?? []);
          this.total.set(res.meta?.total ?? 0);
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

  private ensureSelection(): void {
    const rows = this.rows();
    const current = this.selectedId();
    if (current && rows.some((row) => row._id === current)) return;
    this.selectedId.set(rows[0]?._id ?? null);
  }

  private scrollTo(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 0);
  }
}
