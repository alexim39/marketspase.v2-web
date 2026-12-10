import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterModule } from '@angular/router';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';
import { GetProductService } from '../../get-product.service';
import type { Order } from '../purchases.component';
import {
  downloadOrderReceipt,
  orderFees,
  orderIsResale,
  orderItemCount,
  orderLines,
  orderNumber,
  orderResaleMargin,
  orderShippingLine,
  orderStatusMeta,
  orderTimeline,
  orderItemsSubtotal,
  orderTotal,
  orderEscrowLine,
} from './order-view';

/** Desktop order inspector with items, delivery, totals and reorder actions. */
@Component({
  selector: 'async-purchase-order-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './purchase-order-detail.component.html',
  styleUrls: ['./purchase-order-detail.component.scss'],
})
export class PurchaseOrderDetailComponent {
  private readonly cartApi = inject(GetProductService);
  private readonly ui = inject(UiFeedbackService);
  private readonly router = inject(Router);

  readonly order = input.required<Order>();
  readonly closed = output<void>();

  protected readonly number = computed(() => orderNumber(this.order()));
  protected readonly itemCount = computed(() => orderItemCount(this.order()));
  protected readonly status = computed(() => orderStatusMeta(this.order()));
  protected readonly escrow = computed(() => orderEscrowLine(this.order()));
  protected readonly timeline = computed(() => orderTimeline(this.order()));
  protected readonly lines = computed(() => orderLines(this.order()));
  protected readonly subtotal = computed(() => orderItemsSubtotal(this.order()));
  protected readonly fees = computed(() => orderFees(this.order()));
  protected readonly total = computed(() => orderTotal(this.order()));
  protected readonly resale = computed(() => orderIsResale(this.order()));
  protected readonly resaleMargin = computed(() => orderResaleMargin(this.order()));
  protected readonly shippingLine = computed(() => orderShippingLine(this.order()));

  protected copyOrderNumber(): void {
    const value = this.number();
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      this.ui.info(value);
      return;
    }
    navigator.clipboard.writeText(value).then(
      () => this.ui.success('Order number copied.'),
      () => this.ui.info(value),
    );
  }

  protected reorder(): void {
    let added = 0;

    for (const line of this.lines()) {
      const product = line.item.product;
      if (!product?._id) continue;
      this.cartApi.addToCart(
        {
          _id: product._id,
          name: product.name ?? 'Product',
          img: product.img ?? '',
          price: line.unitPrice,
          category: product.category,
          desc: product.desc,
          saleMode: line.item.saleMode,
          retailPrice: line.item.retailPrice,
        },
        Math.max(line.quantity || 1, 1),
      );
      added += 1;
    }

    if (added === 0) {
      this.ui.info('These products are no longer available. Browse the shop for alternatives.');
      return;
    }

    this.ui.success(`${added} ${added === 1 ? 'product' : 'products'} added to your cart.`);
    void this.router.navigate(['/dashboard/checkout']);
  }

  protected receipt(): void {
    downloadOrderReceipt(this.order());
  }

  protected hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }
}
