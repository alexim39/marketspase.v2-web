import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { StoreOrderSummary } from '../../../../../core/store/store.models';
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
