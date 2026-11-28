import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProductInterface } from '../../monthly-purchase.service';
import { isPriced, productCategory, productHasVideo, productImage, productSummary } from '../../product-display';

/**
 * Desktop storefront masthead with live store stats and a featured product.
 * Presentational: the catalog page owns the state and scroll behaviour.
 */
@Component({
  selector: 'async-store-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatIconModule, RouterModule],
  templateUrl: './store-hero.component.html',
  styleUrls: ['./store-hero.component.scss'],
})
export class StoreHeroComponent {
  readonly loading = input(false);
  readonly productsCount = input(0);
  readonly categoriesCount = input(0);
  readonly availableCount = input(0);
  readonly spotlight = input<ProductInterface | null>(null);

  readonly browse = output<void>();

  protected categoryLabel(product: ProductInterface): string {
    return productCategory(product).label;
  }

  protected imageOf(product: ProductInterface): string {
    return productImage(product);
  }

  protected hasVideo(product: ProductInterface): boolean {
    return productHasVideo(product);
  }

  protected priced(product: ProductInterface): boolean {
    return isPriced(product);
  }

  protected summaryOf(product: ProductInterface): string {
    return productSummary(product);
  }

  protected hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }
}
