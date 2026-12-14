import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { SeoService } from '../../_common/services/seo.service';
import { StoreCustomerOrderSummary } from '../store.models';
import { storeError, StoreService } from '../store.service';

@Component({
  selector: 'async-customer-orders',
  templateUrl: './customer-orders.component.html',
  styleUrls: ['./customer-orders.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, FormsModule, MatIconModule, RouterModule],
})
export class CustomerOrdersComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly storesApi = inject(StoreService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly email = signal('');
  protected readonly requesting = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly orders = signal<StoreCustomerOrderSummary[]>([]);
  protected token = '';

  ngOnInit(): void {
    this.seo.setPage({
      title: 'My orders | MarketSpase Store',
      description: 'Find your MarketSpase Store orders and track delivery with a secure email link.',
      path: '/orders',
    });
    this.token = String(this.route.snapshot.queryParamMap.get('token') ?? '').trim();
    if (this.token) this.load();
  }

  protected request(): void {
    const email = this.email().trim();
    if (!email || !email.includes('@') || this.requesting()) return;
    this.requesting.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.storesApi.requestCustomerOrders(email).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (response) => {
        this.requesting.set(false);
        this.notice.set(response.message || 'If that email has orders, a secure link is on its way.');
      },
      error: (err: unknown) => {
        this.requesting.set(false);
        this.error.set(storeError(err));
      },
    });
  }

  protected statusLabel(order: StoreCustomerOrderSummary): string {
    const labels: Record<string, string> = {
      pending_payment: 'Awaiting payment',
      paid: 'Paid · preparing',
      processing: 'Being prepared',
      shipped: 'In transit',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
      refunded: 'Refunded',
    };
    return labels[order.status] ?? order.status;
  }

  protected statusTone(order: StoreCustomerOrderSummary): string {
    if (order.status === 'delivered') return 'ok';
    if (order.status === 'cancelled' || order.status === 'refunded') return 'bad';
    if (order.status === 'shipped') return 'info';
    return 'warn';
  }

  protected image(image: string): string {
    const value = String(image ?? '').trim();
    if (!value) return '';
    if (/^(https?:)?\/\//i.test(value) || value.startsWith('/')) return value;
    return `/img/products/${value}`;
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.storesApi.customerOrders(this.token).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (response) => {
        this.orders.set(response.data ?? []);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(storeError(err));
        this.loading.set(false);
      },
    });
  }
}
