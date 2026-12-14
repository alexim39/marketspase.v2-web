import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { StoreCartComponent } from '../../catalog/desktop/store-cart.component';
import { ResaleHubFacade } from '../state/resale-hub.facade';
import { ResaleCalculatorComponent } from '../mobile/resale-calculator.component';

interface SortOption {
  key: string;
  label: string;
}

/**
 * Desktop resale workspace.
 *
 * Reseller storefront header, profit calculator, wholesale product table and a
 * full cart panel. Mobile keeps its own native storefront.
 */
@Component({
  selector: 'async-resale-hub-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    PageSkeletonComponent,
    RouterModule,
    StoreCartComponent,
    ResaleCalculatorComponent,
  ],
  templateUrl: './resale-hub.component.html',
  styleUrls: ['./resale-hub.component.scss'],
})
export class ResaleHubDesktopComponent {
  private readonly facade = inject(ResaleHubFacade);

  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly products = this.facade.products;
  protected readonly query = this.facade.query;
  protected readonly category = this.facade.category;
  protected readonly sort = this.facade.sort;
  protected readonly highlightId = this.facade.highlightId;
  protected readonly cart = this.facade.cart;
  protected readonly cartCount = this.facade.cartCount;
  protected readonly cartTotal = this.facade.cartTotal;
  protected readonly isPartner = this.facade.isPartner;
  protected readonly kycReady = this.facade.kycReady;
  protected readonly categories = this.facade.categories;
  protected readonly visible = this.facade.visible;
  protected readonly topMarginPercent = this.facade.topMarginPercent;

  protected readonly sortOptions: SortOption[] = [
    { key: 'recommended', label: 'Recommended' },
    { key: 'margin', label: 'Biggest margin' },
    { key: 'price', label: 'Lowest partner price' },
  ];

  protected activeSortLabel(): string {
    return this.sortOptions.find((option) => option.key === this.sort())?.label ?? 'Recommended';
  }

  protected load(): void { this.facade.load(); }
  protected setQuery(value: string): void { this.facade.setQuery(value); }
  protected setCategory(key: string): void { this.facade.setCategory(key); }
  protected setSort(value: string): void { this.facade.setSort(value); }
  protected resetFilters(): void { this.facade.resetFilters(); }
  protected goToCheckout(): void { this.facade.goToCheckout(); }
  protected incrementCartLine(item: Parameters<ResaleHubFacade['incrementCartLine']>[0]): void { this.facade.incrementCartLine(item); }
  protected decrementCartLine(item: Parameters<ResaleHubFacade['decrementCartLine']>[0]): void { this.facade.decrementCartLine(item); }

  protected retailOf(product: Parameters<ResaleHubFacade['retailOf']>[0]): number { return this.facade.retailOf(product); }
  protected partnerPrice(product: Parameters<ResaleHubFacade['partnerPrice']>[0]): number { return this.facade.partnerPrice(product); }
  protected marginOf(product: Parameters<ResaleHubFacade['marginOf']>[0]): number { return this.facade.marginOf(product); }
  protected marginPercent(product: Parameters<ResaleHubFacade['marginPercent']>[0]): number { return this.facade.marginPercent(product); }
  protected categoryOf(product: Parameters<ResaleHubFacade['categoryOf']>[0]): string { return this.facade.categoryOf(product); }
  protected imageOf(product: Parameters<ResaleHubFacade['imageOf']>[0]): string { return this.facade.imageOf(product); }
  protected hasVideo(product: Parameters<ResaleHubFacade['hasVideo']>[0]): boolean { return this.facade.hasVideo(product); }
  protected stockOf(product: Parameters<ResaleHubFacade['stockOf']>[0]) { return this.facade.stockOf(product); }
  protected outOfStock(product: Parameters<ResaleHubFacade['outOfStock']>[0]): boolean { return this.facade.outOfStock(product); }
  protected quantityInCart(product: Parameters<ResaleHubFacade['quantityInCart']>[0]): number { return this.facade.quantityInCart(product); }
  protected addToCart(product: Parameters<ResaleHubFacade['addToCart']>[0], event?: Event): void { this.facade.addToCart(product, event); }
  protected isPartnerProduct(product: Parameters<ResaleHubFacade['isPartnerProduct']>[0]): boolean { return this.facade.isPartnerProduct(product); }
  protected addingToStore(): string | null { return this.facade.addingToStore(); }
  protected share(product: Parameters<ResaleHubFacade['share']>[0]): void { void this.facade.share(product); }

  protected addActionLabel(product: Parameters<ResaleHubFacade['addToCart']>[0]): string {
    if (this.outOfStock(product)) return 'Out of stock';
    if (this.partnerPrice(product) <= 0) return 'Unavailable';
    if (this.isPartnerProduct(product)) {
      return this.addingToStore() === product._id ? 'Adding…' : 'Add to store';
    }
    return 'Add to cart';
  }

  protected addActionIcon(product: Parameters<ResaleHubFacade['addToCart']>[0]): string {
    if (this.outOfStock(product)) return 'block';
    if (this.partnerPrice(product) <= 0) return 'info';
    if (this.isPartnerProduct(product)) {
      return this.addingToStore() === product._id ? 'hourglass_top' : 'add_business';
    }
    return 'add_shopping_cart';
  }

  protected addActionAria(product: Parameters<ResaleHubFacade['addToCart']>[0]): string {
    if (this.outOfStock(product)) return `${product.name} is out of stock`;
    if (this.partnerPrice(product) <= 0) return `${product.name} does not have a partner price yet`;
    if (this.isPartnerProduct(product)) {
      return this.addingToStore() === product._id
        ? `Adding ${product.name} to your store`
        : `Add ${product.name} to your store`;
    }
    return `Add ${product.name} to the resale cart`;
  }

  protected shareTooltip(product: Parameters<ResaleHubFacade['share']>[0]): string {
    return `Share ${product.name} or copy a ready-to-share caption`;
  }
  protected hideBrokenImage(event: Event): void { this.facade.hideBrokenImage(event); }

  protected scrollToCatalog(): void {
    document.getElementById('resale-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected scrollToCalculator(): void {
    document.getElementById('resale-calculator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
