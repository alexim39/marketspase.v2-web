import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { StoreOrderSummary } from '../../../../../core/store/store.models';
import { StoreService } from '../../../../../core/store/store.service';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';
import { StoreOrdersFacade } from '../state/store-orders.facade';
import { StoreOrdersInsightComponent } from '../insight/store-orders-insight.component';
import { StoreOrderDetailDesktopComponent } from './store-order-detail.component';

/**
 * Desktop store order workspace.
 *
 * A queue of orders with search and status filters beside a selected order
 * workspace for customer, items and fulfilment.
 */
@Component({
  selector: 'async-store-orders-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    TitleCasePipe,
    MatButtonModule,
    MatIconModule,
    PageSkeletonComponent,
    ErrorStateComponent,
    RouterModule,
    StoreOrderDetailDesktopComponent,
    StoreOrdersInsightComponent,
  ],
  templateUrl: './store-orders.component.html',
  styleUrls: ['./store-orders.component.scss'],
})
export class StoreOrdersDesktopComponent implements OnInit {
  private readonly facade = inject(StoreOrdersFacade);
  private readonly storeApi = inject(StoreService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly busyId = this.facade.busyId;
  protected readonly orders = this.facade.orders;
  protected readonly earnings = this.facade.earnings;
  protected readonly filter = this.facade.filter;
  protected readonly openReturns = this.facade.openReturns;
  protected readonly visibleOrders = this.facade.visibleOrders;

  protected readonly query = signal('');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly statementPeriod = signal<'this-month' | 'last-month' | 'last-30'>('this-month');
  protected readonly statementBusy = signal(false);

  protected readonly actionOrderCount = computed(() => (
    this.orders().filter((order) => ['paid', 'processing', 'shipped'].includes(order.status)).length
  ));

  protected readonly deliveredCount = computed(() => (
    this.orders().filter((order) => order.status === 'delivered').length
  ));

  protected readonly filteredOrders = computed(() => {
    const query = this.query().trim().toLowerCase();
    if (!query) return this.visibleOrders();
    return this.visibleOrders().filter((order) => (
      `${order.orderNumber ?? ''} ${order.customer?.name ?? ''} ${order.customer?.email ?? ''} ${order.customer?.phone ?? ''} ${order.reference ?? ''}`
        .toLowerCase()
        .includes(query)
    ));
  });

  protected readonly selectedOrder = computed(() => {
    const rows = this.filteredOrders();
    return rows.find((order) => order.id === this.selectedId()) ?? rows[0] ?? null;
  });

  ngOnInit(): void { this.facade.ensureLoaded(); }

  protected reload(): void { this.facade.reload(); }
  protected setFilter(filter: Parameters<StoreOrdersFacade['setFilter']>[0]): void { this.facade.setFilter(filter); }
  protected setQuery(value: string): void { this.query.set(value); }
  protected clearQuery(): void { this.query.set(''); }

  protected exportCsv(): void {
    if (typeof document === 'undefined') return;
    const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const rows = [
      ['Order', 'Date', 'Status', 'Customer', 'Phone', 'Email', 'Items', 'Total', 'Earnings', 'Delivery'],
      ...this.filteredOrders().map((order) => [
        order.orderNumber,
        order.createdAt,
        order.status,
        order.customer.name,
        order.customer.phone,
        order.customer.email,
        order.items.map((item) => `${item.quantity}x ${item.name}`).join(' | '),
        order.amounts.total,
        order.amounts.partnerPending,
        order.deliveryMethod === 'pickup' ? 'Pickup' : 'Delivery',
      ]),
    ];
    const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `store-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected downloadStatement(): void {
    if (this.statementBusy()) return;
    const now = new Date();
    let from: Date;
    let to: Date;
    if (this.statementPeriod() === 'last-month') {
      from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
    } else if (this.statementPeriod() === 'last-30') {
      to = now;
      from = new Date(now.getTime() - 29 * 86400000);
    } else {
      from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      to = now;
    }
    const iso = (value: Date) => value.toISOString().slice(0, 10);
    this.statementBusy.set(true);
    this.storeApi.statement(iso(from), iso(to)).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.statementBusy.set(false)),
    ).subscribe({
      next: (blob) => {
        if (typeof document === 'undefined') return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `marketspase-statement-${iso(from)}-${iso(to)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        this.ui.success('Statement downloaded');
      },
      error: (err: ApiError) => this.ui.error(userError(err)),
    });
  }
  protected selectOrder(id: string): void { this.selectedId.set(id); }
  protected decideReturn(request: Parameters<StoreOrdersFacade['decideReturn']>[0], action: 'approve' | 'reject' | 'receive'): void {
    this.facade.decideReturn(request, action);
  }

  protected selectReturnOrder(orderId: string): void {
    this.query.set('');
    this.facade.setFilter('all');
    this.selectedId.set(orderId);
    if (typeof document !== 'undefined') {
      requestAnimationFrame(() => {
        document.getElementById('order-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  protected statusLabel(status: string): string { return this.facade.statusLabel(status); }
  protected escrowLabel(order: StoreOrderSummary): string { return this.facade.escrowLabel(order); }
  protected totalUnits(order: StoreOrderSummary): number { return this.facade.totalUnits(order); }

  protected statusTone(status: string): string {
    if (status === 'delivered') return 'ok';
    if (status === 'cancelled' || status === 'refunded') return 'bad';
    if (status === 'pending_payment') return 'neutral';
    return 'warn';
  }

  protected firstItemImage(order: StoreOrderSummary): string {
    const item = order.items.find((row) => row.image);
    return item ? this.imageUrl(item.image) : '';
  }

  protected imageUrl(image: string): string {
    const value = String(image ?? '').trim();
    if (!value) return '';
    if (/^(https?:)?\/\//i.test(value) || value.startsWith('/')) return value;
    if (value.startsWith('assets/')) return `/${value}`;
    if (/\.(png|jpe?g|webp|gif|avif)$/i.test(value)) return `/img/products/${value}`;
    return `/img/products/${value}.PNG`;
  }

  protected hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }
}
