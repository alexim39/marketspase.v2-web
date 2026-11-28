import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, TitleCasePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { PurchasesFacade } from '../state/purchases.facade';
import { PurchaseOrderCardComponent } from './purchase-order-card.component';

type OrderTab = 'all' | 'pending' | 'fulfilled' | 'cancelled';

const CANCELLED = ['Cancelled', 'Voided'];

/**
 * Native mobile order history.
 *
 * Purchase summary, searchable status filters and visually rich order cards
 * with receipts, delivery details and one-tap reordering.
 */
@Component({
  selector: 'async-purchases-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    TitleCasePipe,
    MatButtonModule,
    MatIconModule,
    RouterModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    PurchaseOrderCardComponent,
  ],
  templateUrl: './purchases.component.html',
  styleUrls: ['./purchases.component.scss'],
})
export class PurchasesMobileComponent implements OnInit {
  private readonly facade = inject(PurchasesFacade);

  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly orders = this.facade.orders;

  protected readonly activeTab = signal<OrderTab>('all');
  protected readonly query = signal('');

  protected readonly sortedOrders = computed(() => (
    [...this.orders()].sort((a, b) => (
      new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
    ))
  ));

  protected readonly pendingCount = computed(() => (
    this.orders().filter((order) => order.orderStatus === 'Pending').length
  ));

  protected readonly totalSpent = computed(() => (
    this.orders()
      .filter((order) => !CANCELLED.includes(order.orderStatus))
      .reduce((sum, order) => sum + (Number(order.totalCost) || 0), 0)
  ));

  protected readonly tabs = computed(() => [
    { key: 'all' as const, label: 'All', count: this.orders().length },
    { key: 'pending' as const, label: 'Pending', count: this.pendingCount() },
    {
      key: 'fulfilled' as const,
      label: 'Fulfilled',
      count: this.orders().filter((order) => order.orderStatus === 'Fulfilled').length,
    },
    {
      key: 'cancelled' as const,
      label: 'Cancelled',
      count: this.orders().filter((order) => CANCELLED.includes(order.orderStatus)).length,
    },
  ]);

  protected readonly visibleOrders = computed(() => {
    const tab = this.activeTab();
    const query = this.query().trim().toLowerCase();
    return this.sortedOrders().filter((order) => {
      if (tab === 'pending' && order.orderStatus !== 'Pending') return false;
      if (tab === 'fulfilled' && order.orderStatus !== 'Fulfilled') return false;
      if (tab === 'cancelled' && !CANCELLED.includes(order.orderStatus)) return false;
      if (!query) return true;
      const haystack = [
        order.orderNumber ?? '',
        ...(order.products ?? []).map((item) => item.product?.name ?? ''),
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
  });

  ngOnInit(): void { this.facade.ensureLoaded(); }
  protected load(): void { this.facade.load(); }
  protected setTab(tab: OrderTab): void { this.activeTab.set(tab); }
  protected setQuery(value: string): void { this.query.set(String(value ?? '')); }
  protected clearQuery(): void { this.query.set(''); }
  protected viewAll(): void { this.activeTab.set('all'); this.query.set(''); }
}
