import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProductInterface } from '../../monthly-purchase.service';
import { productImage, productPrice } from '../../product-display';

/**
 * Sticky desktop cart sidebar.
 *
 * The catalog page owns cart state; this component renders the lines and emits
 * quantity and checkout intents so the same store logic stays in one place.
 */
@Component({
  selector: 'async-store-cart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './store-cart.component.html',
  styleUrls: ['./store-cart.component.scss'],
})
export class StoreCartComponent {
  readonly cart = input<ProductInterface[]>([]);
  readonly cartCount = input(0);
  readonly cartTotal = input(0);

  readonly increment = output<ProductInterface>();
  readonly decrement = output<ProductInterface>();
  readonly checkout = output<void>();
  readonly browse = output<void>();

  protected priceOf(item: ProductInterface): number {
    return productPrice(item);
  }

  protected imageOf(item: ProductInterface): string {
    return productImage(item);
  }

  protected hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }
}
