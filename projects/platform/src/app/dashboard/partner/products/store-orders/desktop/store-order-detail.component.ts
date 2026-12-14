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

  protected printPackingSlip(order: StoreOrderSummary): void {
    if (typeof window === 'undefined') return;
    const escape = (value: unknown) => String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
    const rows = order.items.map((item) => (
      `<tr><td>${escape(item.name)}</td><td>${item.quantity}</td><td>${escape(item.category)}</td></tr>`
    )).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Packing slip ${escape(order.orderNumber)}</title>
      <style>body{font-family:system-ui,sans-serif;padding:32px;color:#1f2937}h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:24px 0 8px}p{margin:2px 0;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;font-size:13px}th{font-size:11px;text-transform:uppercase;color:#6b7280}.meta{color:#6b7280;font-size:12px}</style></head>
      <body>
        <h1>Packing slip</h1>
        <p class="meta">${escape(order.orderNumber)} · ${escape(order.store.name)}</p>
        <h2>Deliver to</h2>
        <p><strong>${escape(order.customer.name)}</strong></p>
        <p>${escape(order.customer.street)}</p>
        <p>${escape(order.customer.city)}, ${escape(order.customer.state)}, ${escape(order.customer.country)}</p>
        <p>${escape(order.customer.phone)} · ${escape(order.customer.email)}</p>
        ${order.customer.note ? `<p class="meta">Note: ${escape(order.customer.note)}</p>` : ''}
        <h2>Items</h2>
        <table><thead><tr><th>Product</th><th>Qty</th><th>Category</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="meta" style="margin-top:24px">Printed from MarketSpase · ${new Date().toLocaleString('en-NG')}</p>
      </body></html>`;
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  }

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
