import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProductPageFacade } from '../state/product-page.facade';
import { productPrice } from '../../product-display';

/**
 * Desktop purchase panel for a product.
 *
 * Shows identity, price, stock and quantity with a live total, then the
 * add-to-cart, buy-now and resale paths. The page owns media and details.
 */
@Component({
  selector: 'async-product-buy-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './product-buy-panel.component.html',
  styleUrls: ['./product-buy-panel.component.scss'],
})
export class ProductBuyPanelComponent {
  private readonly facade = inject(ProductPageFacade);

  protected readonly product = this.facade.product;
  protected readonly category = this.facade.category;
  protected readonly stock = this.facade.stock;
  protected readonly summary = this.facade.summary;
  protected readonly quantity = this.facade.quantity;
  protected readonly maxQuantity = this.facade.maxQuantity;
  protected readonly priced = this.facade.priced;
  protected readonly addedQuantity = this.facade.addedQuantity;
  protected readonly isPartner = this.facade.isPartner;
  protected readonly cartCount = this.facade.cartCount;
  protected readonly canListInStore = this.facade.canListInStore;
  protected readonly listingPrice = this.facade.listingPrice;
  protected readonly listingBusy = this.facade.listingBusy;

  protected total(): number {
    const product = this.product();
    return product ? productPrice(product) * this.quantity() : 0;
  }

  protected outOfStock(product: Parameters<ProductPageFacade['outOfStock']>[0]): boolean {
    return this.facade.outOfStock(product);
  }

  protected increment(): void { this.facade.increment(); }
  protected decrement(): void { this.facade.decrement(); }
  protected addToCart(): void { this.facade.addToCart(); }
  protected buyNow(): void { this.facade.buyNow(); }
  protected share(): void { this.facade.share(); }
  protected setListingPrice(value: unknown): void { this.facade.setListingPrice(value); }
  protected listInStore(): void { this.facade.listInStore(); }
}
