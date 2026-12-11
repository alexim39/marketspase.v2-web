import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { environment } from '../../../../environments/environment';
import { AdminStoreService } from '../../../core/store-admin/admin-store.service';
import {
  AdminSettlements,
  AdminStoreOrder,
  AdminStoreReturn,
} from '../../../core/store-admin/admin-store.models';
import { ApiError, userError } from '../../../core/http/api-error';
import { UiFeedbackService } from '../../../core/ui/ui-feedback.service';

type Tab = 'orders' | 'returns';
type OrderActionKind = 'release' | 'refund';
type ReturnFilter = 'open' | 'all' | 'refunded' | 'closed';

interface OrderActionTarget {
  order: AdminStoreOrder;
  kind: OrderActionKind;
}

interface TimelineEvent {
  label: string;
  at: string;
  tone: 'ok' | 'info' | 'warn' | 'bad' | 'neutral';
}

const OPEN_RETURN_STATUSES = ['requested', 'approved', 'received'];
const REFUNDABLE_RETURN_STATUS = 'received';

/**
 * Store order operations desk. Orders are inspected in a master/detail
 * workspace; escrow release and refunds are explicit, money-moving decisions.
 * Returns live in a separate after-sales workspace. Settlement totals stay
 * global and are never derived from the filtered order list.
 */
@Component({
  selector: 'async-admin-store-orders',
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
    MatSelectModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './admin-store-orders.component.html',
  styleUrls: ['./admin-store-orders.component.scss'],
})
export class AdminStoreOrdersComponent implements OnInit {
  private readonly storeApi = inject(AdminStoreService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly storeUrl = environment.storeUrl;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);

  protected readonly orders = signal<AdminStoreOrder[]>([]);
  protected readonly returns = signal<AdminStoreReturn[]>([]);
  protected readonly settlements = signal<AdminSettlements | null>(null);
  protected readonly busyId = signal<string | null>(null);

  protected readonly tab = signal<Tab>('orders');
  protected readonly statusFilter = signal('all');
  protected readonly searchText = signal('');
  protected readonly query = signal('');
  protected readonly selectedOrderId = signal<string | null>(null);

  protected readonly orderAction = signal<OrderActionTarget | null>(null);
  protected readonly orderActionReason = signal('');
  protected readonly returnTarget = signal<AdminStoreReturn | null>(null);
  protected readonly returnReason = signal('');
  protected readonly returnFilter = signal<ReturnFilter>('open');

  protected readonly orderStatusOptions = [
    { label: 'All orders', value: 'all' },
    { label: 'Awaiting payment', value: 'pending_payment' },
    { label: 'Paid', value: 'paid' },
    { label: 'Processing', value: 'processing' },
    { label: 'Shipped', value: 'shipped' },
    { label: 'Delivered', value: 'delivered' },
    { label: 'Cancelled', value: 'cancelled' },
    { label: 'Refunded', value: 'refunded' },
  ];

  protected readonly returnFilters: ReadonlyArray<{ label: string; value: ReturnFilter }> = [
    { label: 'Open', value: 'open' },
    { label: 'All', value: 'all' },
    { label: 'Refunded', value: 'refunded' },
    { label: 'Closed', value: 'closed' },
  ];

  protected readonly selectedOrder = computed(
    () => this.orders().find((order) => order.id === this.selectedOrderId()) ?? null,
  );

  protected readonly returnCounts = computed(() => {
    const all = this.returns();
    return {
      open: all.filter((request) => OPEN_RETURN_STATUSES.includes(request.status)).length,
      all: all.length,
      refunded: all.filter((request) => request.status === 'refunded').length,
      closed: all.filter((request) => ['rejected', 'cancelled'].includes(request.status)).length,
    };
  });

  protected readonly filteredReturns = computed(() => {
    const filter = this.returnFilter();
    const all = this.returns();
    if (filter === 'all') return all;
    if (filter === 'refunded') return all.filter((request) => request.status === 'refunded');
    if (filter === 'closed') {
      return all.filter((request) => ['rejected', 'cancelled'].includes(request.status));
    }
    return all.filter((request) => OPEN_RETURN_STATUSES.includes(request.status));
  });

  protected readonly hasOrderFilters = computed(
    () => this.searchText().trim() !== '' || this.statusFilter() !== 'all',
  );

  protected readonly refreshing = computed(() => this.loading() || !!this.busyId());

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private loadRequest = 0;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) clearTimeout(this.searchTimer);
    });
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.error.set(null);
    this.actionError.set(null);
    this.cancelOrderAction();
    this.cancelReturnRefund();
    forkJoin([
      this.storeApi.orders({
        q: this.query(),
        status: this.statusFilter() === 'all' ? undefined : this.statusFilter(),
        limit: 200,
      }),
      this.storeApi.settlements(),
      this.storeApi.returns(),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([orders, settlements, returns]) => {
          if (request !== this.loadRequest) return;
          this.orders.set(orders.data ?? []);
          this.settlements.set(settlements.data ?? null);
          this.returns.set(returns.data ?? []);
          this.loading.set(false);
          this.ensureOrderSelection();
        },
        error: (err: ApiError) => {
          if (request !== this.loadRequest) return;
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchText.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.query.set(value.trim());
      this.applyOrderFilters();
    }, 300);
  }

  protected clearSearch(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.query.set('');
    this.applyOrderFilters();
  }

  protected setStatusFilter(status: string): void {
    if (this.statusFilter() === status) return;
    this.statusFilter.set(status);
    this.applyOrderFilters();
  }

  protected clearOrderFilters(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.query.set('');
    this.statusFilter.set('all');
    this.applyOrderFilters();
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    this.actionError.set(null);
    this.cancelOrderAction();
    this.cancelReturnRefund();
    if (tab === 'orders') this.ensureOrderSelection();
  }

  protected selectOrder(order: AdminStoreOrder, reveal = true): void {
    if (this.busyId()) return;
    this.selectedOrderId.set(order.id);
    this.cancelOrderAction();
    this.actionError.set(null);
    if (reveal && this.isNarrow()) this.scrollTo('order-detail');
  }

  protected clearOrderSelection(): void {
    this.selectedOrderId.set(null);
    this.cancelOrderAction();
    if (this.isNarrow()) this.scrollTo('orders-list');
  }

  protected setReturnFilter(filter: ReturnFilter): void {
    this.returnFilter.set(filter);
    this.cancelReturnRefund();
    this.actionError.set(null);
  }

  protected returnCountFor(filter: ReturnFilter): number {
    if (filter === 'all') return this.returnCounts().all;
    if (filter === 'refunded') return this.returnCounts().refunded;
    if (filter === 'closed') return this.returnCounts().closed;
    return this.returnCounts().open;
  }

  protected startOrderAction(order: AdminStoreOrder, kind: OrderActionKind): void {
    if (this.busyId()) return;
    this.cancelReturnRefund();
    this.orderAction.set({ order, kind });
    this.orderActionReason.set('');
    this.actionError.set(null);
    this.scrollTo('order-action');
  }

  protected cancelOrderAction(): void {
    this.orderAction.set(null);
    this.orderActionReason.set('');
  }

  protected confirmOrderAction(): void {
    const target = this.orderAction();
    if (!target || this.busyId()) return;
    const reason = this.orderActionReason().trim();
    if (target.kind === 'refund' && reason.length < 3) {
      this.ui.info('Add a short reason before refunding.');
      return;
    }
    this.busyId.set(target.order.id);
    this.actionError.set(null);
    const request = target.kind === 'release'
      ? this.storeApi.releaseEscrow(target.order.id)
      : this.storeApi.refundOrder(target.order.id, reason);
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busyId.set(null)),
      )
      .subscribe({
        next: () => {
          this.ui.success(target.kind === 'release'
            ? 'Escrow released to the partner wallet'
            : `Order ${target.order.orderNumber} refunded`);
          this.cancelOrderAction();
          this.load();
        },
        error: (err: ApiError) => {
          const message = userError(err);
          this.actionError.set(message);
          this.ui.error(message);
        },
      });
  }

  protected startReturnRefund(request: AdminStoreReturn): void {
    if (this.busyId() || request.status !== REFUNDABLE_RETURN_STATUS) return;
    this.cancelOrderAction();
    this.returnTarget.set(request);
    this.returnReason.set(request.reason || 'Return received; refund approved');
    this.actionError.set(null);
    this.scrollTo('return-action');
  }

  protected cancelReturnRefund(): void {
    this.returnTarget.set(null);
    this.returnReason.set('');
  }

  protected confirmReturnRefund(): void {
    const target = this.returnTarget();
    const reason = this.returnReason().trim();
    if (!target || reason.length < 3 || this.busyId()) return;
    this.busyId.set(`return:${target.id}`);
    this.actionError.set(null);
    this.storeApi
      .refundReturn(target.id, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busyId.set(null)),
      )
      .subscribe({
        next: () => {
          this.ui.success(`Return ${target.orderNumber} refunded`);
          this.cancelReturnRefund();
          this.load();
        },
        error: (err: ApiError) => {
          const message = userError(err);
          this.actionError.set(message);
          this.ui.error(message);
        },
      });
  }

  protected reviewReturns(): void {
    this.tab.set('returns');
    this.returnFilter.set('open');
    this.cancelOrderAction();
    this.cancelReturnRefund();
    this.scrollTo('order-tabs');
  }

  protected reviewReleaseQueue(): void {
    this.tab.set('orders');
    this.statusFilter.set('delivered');
    this.applyOrderFilters();
    this.scrollTo('orders-list');
  }

  protected money(value: number | null | undefined): string {
    if (value === null || value === undefined) return '–';
    return `₦${(Number(value) || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }

  protected units(order: AdminStoreOrder): number {
    return order.items.reduce((sum, item) => sum + item.quantity, 0);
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

  protected paymentStatusLabel(status: string): string {
    if (status === 'paid') return 'Paid';
    if (status === 'pending') return 'Pending';
    if (status === 'failed') return 'Failed';
    return status || 'Unknown';
  }

  protected paymentStatusClass(status: string): string {
    if (status === 'paid') return 'status-pill is-ok';
    if (status === 'pending') return 'status-pill is-warn';
    if (status === 'failed') return 'status-pill is-bad';
    return 'status-pill';
  }

  protected escrowLabel(order: AdminStoreOrder): string {
    if (order.escrow.status === 'held') return 'In escrow';
    if (order.escrow.status === 'released') return 'Released';
    return 'Not funded';
  }

  protected escrowClass(order: AdminStoreOrder): string {
    if (order.escrow.status === 'held') return 'status-pill is-warn';
    if (order.escrow.status === 'released') return 'status-pill is-ok';
    return 'status-pill';
  }

  protected returnStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      requested: 'Requested',
      approved: 'Approved',
      rejected: 'Rejected',
      received: 'Received',
      refunded: 'Refunded',
      cancelled: 'Cancelled',
    };
    return labels[status] ?? status.replace(/_/g, ' ');
  }

  protected returnStatusClass(status: string): string {
    if (status === 'received') return 'status-pill is-ok';
    if (status === 'approved') return 'status-pill is-info';
    if (status === 'requested') return 'status-pill is-warn';
    if (status === 'rejected' || status === 'cancelled') return 'status-pill is-bad';
    return 'status-pill';
  }

  protected orderTimeline(order: AdminStoreOrder): TimelineEvent[] {
    const events: TimelineEvent[] = [
      { label: 'Order placed', at: order.createdAt, tone: 'neutral' },
    ];
    if (order.paidAt) events.push({ label: 'Payment received', at: order.paidAt, tone: 'ok' });
    if (order.deliveredAt) events.push({ label: 'Delivered', at: order.deliveredAt, tone: 'ok' });
    if (order.escrow.releaseAt) {
      events.push({ label: 'Escrow release due', at: order.escrow.releaseAt, tone: 'info' });
    }
    if (order.escrow.releasedAt) {
      events.push({ label: 'Escrow released', at: order.escrow.releasedAt, tone: 'ok' });
    }
    if (order.refundedAt) events.push({ label: 'Refunded', at: order.refundedAt, tone: 'bad' });
    return events.sort((a, b) => this.time(a.at) - this.time(b.at));
  }

  protected orderActionTitle(kind: OrderActionKind): string {
    return kind === 'release' ? 'Release escrow' : 'Refund customer';
  }

  protected orderActionCopy(target: OrderActionTarget): string {
    if (target.kind === 'release') {
      return `Release ${this.money(target.order.amounts.partnerPending)} to ${target.order.store.name}? The order is delivered and the partner's pending balance moves to their wallet.`;
    }
    return `Refund ${this.money(target.order.amounts.total)} to ${target.order.customer.name} through Paystack. This cannot be undone.`;
  }

  protected orderActionConfirmLabel(target: OrderActionTarget): string {
    return target.kind === 'release'
      ? 'Release escrow'
      : `Refund ${this.money(target.order.amounts.total)}`;
  }

  protected emptyOrderTitle(): string {
    return this.hasOrderFilters() ? 'No orders match this view' : 'No store orders yet';
  }

  protected emptyOrderMessage(): string {
    return this.hasOrderFilters()
      ? 'Try another status or clear the search to see the full order history.'
      : 'Customer orders across partner stores will appear here.';
  }

  protected emptyReturnTitle(): string {
    if (this.returnFilter() === 'open' && this.returns().length > 0) return 'No open returns';
    if (this.returns().length === 0) return 'No return requests yet';
    return 'No returns match this view';
  }

  protected emptyReturnMessage(): string {
    if (this.returnFilter() === 'open' && this.returns().length > 0) {
      return 'Every return request has been resolved. Switch to All to review the after-sales history.';
    }
    if (this.returns().length === 0) {
      return 'Return requests appear here after a customer asks to send an item back.';
    }
    return 'Try another return status to see the rest of the after-sales history.';
  }

  protected showAllReturns(): void {
    this.setReturnFilter('all');
  }

  private applyOrderFilters(): void {
    this.selectedOrderId.set(null);
    this.orders.set([]);
    this.cancelOrderAction();
    this.cancelReturnRefund();
    this.load();
  }

  private ensureOrderSelection(): void {
    const current = this.selectedOrderId();
    if (current && this.orders().some((order) => order.id === current)) return;
    if (this.orders().length > 0 && !this.isNarrow()) {
      this.selectedOrderId.set(this.orders()[0].id);
      return;
    }
    this.selectedOrderId.set(null);
  }

  private time(value: string | null | undefined): number {
    if (!value) return 0;
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : 0;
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
