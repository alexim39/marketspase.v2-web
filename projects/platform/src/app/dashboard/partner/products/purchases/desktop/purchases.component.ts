import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CurrencyPipe, DatePipe, isPlatformBrowser } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { PurchasesFacade } from '../state/purchases.facade';
import type { Order } from '../purchases.component';
import { PurchaseOrderDetailComponent } from './purchase-order-detail.component';
import {
  orderIsCancelled,
  orderIsResale,
  orderItemCount,
  orderItemImage,
  orderItemName,
  orderNumber,
  orderResaleMargin,
  orderSearchText,
  orderStatusLabel,
  orderStatusTone,
  orderTotal,
} from './order-view';

type FilterTab = 'all' | 'pending' | 'fulfilled' | 'cancelled';
type SortKey = 'newest' | 'oldest' | 'highest' | 'lowest';

type OrderRow = {
  order: Order;
  id: string;
  number: string;
  statusLabel: string;
  tone: string;
  resale: boolean;
  itemCount: number;
  firstImage: string;
  firstItemName: string;
  extraProducts: number;
  total: number;
  margin: number;
};

/** Desktop purchase workspace: order index, summary metrics and a native inspector. */
@Component({
  selector: 'async-purchases-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    RouterModule,
    PageSkeletonComponent,
    PurchaseOrderDetailComponent,
  ],
  templateUrl: './purchases.component.html',
  styleUrls: ['./purchases.component.scss'],
})
export class PurchasesDesktopComponent implements OnInit {
  protected readonly vm = inject(PurchasesFacade);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly detailPane = viewChild<ElementRef<HTMLElement>>('detailPane');

  protected readonly narrow = signal(false);
  protected readonly activeTab = signal<FilterTab>('all');
  protected readonly query = signal('');
  protected readonly sort = signal<SortKey>('newest');
  private readonly selectedId = signal<string | null>(null);

  private media: MediaQueryList | null = null;
  private mediaListener: ((event: MediaQueryListEvent) => void) | null = null;

  protected readonly totalOrders = computed(() => this.vm.orders().length);

  protected readonly totalUnits = computed(() => (
    this.vm.orders().reduce((sum, order) => sum + orderItemCount(order), 0)
  ));

  protected readonly pendingCount = computed(() => (
    this.vm.orders().filter((order) => order.orderStatus === 'Pending').length
  ));

  protected readonly fulfilledCount = computed(() => (
    this.vm.orders().filter((order) => order.orderStatus === 'Fulfilled').length
  ));

  protected readonly cancelledCount = computed(() => (
    this.vm.orders().filter((order) => orderIsCancelled(order)).length
  ));

  protected readonly totalSpent = computed(() => (
    this.vm.orders()
      .filter((order) => !orderIsCancelled(order))
      .reduce((sum, order) => sum + orderTotal(order), 0)
  ));

  protected readonly pendingValue = computed(() => (
    this.vm.orders()
      .filter((order) => order.orderStatus === 'Pending')
      .reduce((sum, order) => sum + orderTotal(order), 0)
  ));

  protected readonly resaleMarginTotal = computed(() => (
    this.vm.orders()
      .filter((order) => !orderIsCancelled(order))
      .reduce((sum, order) => sum + orderResaleMargin(order), 0)
  ));

  protected readonly tabs = computed(() => [
    { key: 'all' as const, label: 'All', count: this.totalOrders() },
    { key: 'pending' as const, label: 'Pending', count: this.pendingCount() },
    { key: 'fulfilled' as const, label: 'Fulfilled', count: this.fulfilledCount() },
    { key: 'cancelled' as const, label: 'Cancelled', count: this.cancelledCount() },
  ]);

  private readonly filteredOrders = computed(() => {
    const tab = this.activeTab();
    const query = this.query().trim().toLowerCase();

    return this.vm.orders().filter((order) => {
      if (tab === 'pending' && order.orderStatus !== 'Pending') return false;
      if (tab === 'fulfilled' && order.orderStatus !== 'Fulfilled') return false;
      if (tab === 'cancelled' && !orderIsCancelled(order)) return false;
      if (!query) return true;
      return orderSearchText(order).includes(query);
    });
  });

  protected readonly visibleOrders = computed(() => {
    const rows = [...this.filteredOrders()];
    switch (this.sort()) {
      case 'oldest':
        return rows.sort((a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime());
      case 'highest':
        return rows.sort((a, b) => orderTotal(b) - orderTotal(a));
      case 'lowest':
        return rows.sort((a, b) => orderTotal(a) - orderTotal(b));
      default:
        return rows.sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
    }
  });

  protected readonly rows = computed<OrderRow[]>(() => this.visibleOrders().map((order) => {
    const first = order.products?.[0] ?? null;
    return {
      order,
      id: order._id,
      number: orderNumber(order),
      statusLabel: orderStatusLabel(order.orderStatus),
      tone: orderStatusTone(order.orderStatus),
      resale: orderIsResale(order),
      itemCount: orderItemCount(order),
      firstImage: first ? orderItemImage(first) : '',
      firstItemName: first ? orderItemName(first) : 'No items recorded',
      extraProducts: Math.max((order.products ?? []).length - 1, 0),
      total: orderTotal(order),
      margin: orderResaleMargin(order),
    };
  }));

  protected readonly selectedOrder = computed(() => {
    const rows = this.visibleOrders();
    if (rows.length === 0) return null;

    const selectedId = this.selectedId();
    if (selectedId) {
      const found = rows.find((order) => order._id === selectedId);
      if (found) return found;
    }

    return this.narrow() ? null : rows[0];
  });

  protected readonly selectedIdValue = computed(() => this.selectedOrder()?._id ?? null);

  protected readonly sortLabel = computed(() => {
    switch (this.sort()) {
      case 'oldest': return 'Oldest first';
      case 'highest': return 'Highest total';
      case 'lowest': return 'Lowest total';
      default: return 'Newest first';
    }
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.media = window.matchMedia('(max-width: 1179.98px)');
      this.narrow.set(this.media.matches);
      this.mediaListener = (event) => this.narrow.set(event.matches);
      this.media.addEventListener('change', this.mediaListener);
      this.destroyRef.onDestroy(() => {
        if (this.media && this.mediaListener) {
          this.media.removeEventListener('change', this.mediaListener);
        }
        document.body.style.overflow = '';
      });
    }

    effect(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      const lock = this.narrow() && Boolean(this.selectedOrder());
      document.body.style.overflow = lock ? 'hidden' : '';
    });
  }

  ngOnInit(): void {
    this.vm.ensureLoaded();
  }

  protected refresh(): void {
    this.vm.load();
  }

  protected setTab(tab: FilterTab): void {
    this.activeTab.set(tab);
  }

  protected setQuery(value: unknown): void {
    this.query.set(String(value ?? ''));
  }

  protected clearQuery(): void {
    this.query.set('');
  }

  protected setSort(value: unknown): void {
    const next = String(value ?? 'newest') as SortKey;
    if (next === 'newest' || next === 'oldest' || next === 'highest' || next === 'lowest') {
      this.sort.set(next);
    }
  }

  protected selectOrder(id: string): void {
    this.selectedId.set(id);
    if (this.narrow() && isPlatformBrowser(this.platformId)) {
      window.setTimeout(() => {
        if (this.selectedId()) this.detailPane()?.nativeElement.focus();
      }, 220);
    }
  }

  protected closeDetail(): void {
    const id = this.selectedIdValue();
    this.selectedId.set(null);
    if (this.narrow() && id && isPlatformBrowser(this.platformId)) {
      window.setTimeout(() => {
        if (this.selectedId()) return;
        const row = Array.from(document.querySelectorAll<HTMLElement>('.order-row'))
          .find((element) => element.dataset['orderId'] === id);
        row?.focus();
      }, 220);
    }
  }

  protected hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }

  @HostListener('document:keydown', ['$event'])
  protected handleShortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const typing = Boolean(target?.closest('input, textarea, select, [contenteditable="true"]'));

    if (event.key === 'Escape') {
      if (this.narrow() && this.selectedIdValue()) {
        this.closeDetail();
        event.preventDefault();
        return;
      }
      if (this.query()) {
        this.clearQuery();
        event.preventDefault();
      }
      return;
    }

    if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      this.searchInput()?.nativeElement.focus();
    }
  }
}
