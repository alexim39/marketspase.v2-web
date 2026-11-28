import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { StoreOrderSummary } from '../../../../../core/store/store.models';
import { StoreOrdersFacade } from '../state/store-orders.facade';

const PROGRESS_STEPS = [
  { key: 'paid', label: 'Paid' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
];

/** Desktop order detail workspace for a selected store order. */
@Component({
  selector: 'async-store-order-detail-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, TitleCasePipe, MatButtonModule, MatIconModule],
  templateUrl: './store-order-detail.component.html',
  styleUrls: ['./store-order-detail.component.scss'],
})
export class StoreOrderDetailDesktopComponent {
  private readonly facade = inject(StoreOrdersFacade);

  readonly order = input.required<StoreOrderSummary>();

  protected readonly busyId = this.facade.busyId;
  protected readonly progressSteps = PROGRESS_STEPS;

  protected draft(order: StoreOrderSummary): { courier: string; trackingNumber: string } {
    return this.facade.draft(order);
  }

  protected setDraft(orderId: string, field: 'courier' | 'trackingNumber', value: unknown): void {
    this.facade.setDraft(orderId, field, value);
  }

  protected transition(order: StoreOrderSummary, status: 'processing' | 'shipped' | 'delivered'): void {
    void this.facade.transition(order, status);
  }

  protected copyAddress(order: StoreOrderSummary): void { this.facade.copyOrderAddress(order); }
  protected statusLabel(status: string): string { return this.facade.statusLabel(status); }
  protected escrowLabel(order: StoreOrderSummary): string { return this.facade.escrowLabel(order); }
  protected totalUnits(order: StoreOrderSummary): number { return this.facade.totalUnits(order); }

  protected progressIndex(status: string): number {
    if (status === 'paid') return 1;
    if (status === 'processing') return 2;
    if (status === 'shipped') return 3;
    if (status === 'delivered') return 4;
    return 0;
  }

  protected statusTone(status: string): string {
    if (status === 'delivered') return 'ok';
    if (status === 'cancelled' || status === 'refunded') return 'bad';
    if (status === 'pending_payment') return 'neutral';
    return 'warn';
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
