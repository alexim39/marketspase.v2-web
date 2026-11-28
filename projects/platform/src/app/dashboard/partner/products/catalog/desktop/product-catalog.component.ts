import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterModule } from '@angular/router';
import { ProductCatalogFacade } from '../state/product-catalog.facade';
import { StoreCartComponent } from './store-cart.component';
import { StoreHeroComponent } from './store-hero.component';

interface SortOption {
  key: string;
  label: string;
}

type CatalogView = 'grid' | 'list';
type CatalogProduct = Parameters<ProductCatalogFacade['categoryOf']>[0];

/**
 * Desktop partner store.
 *
 * A persistent storefront with search, category filters, grid/list layouts,
 * quick cart controls and a sticky checkout panel. Mobile keeps its own
 * native catalog view.
 */
@Component({
  selector: 'async-product-catalog-desktop',
  templateUrl: './product-catalog.component.html',
  styleUrls: ['./product-catalog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    RouterModule,
    StoreCartComponent,
    StoreHeroComponent,
  ],
})
export class ProductCatalogDesktopComponent {
  private readonly facade = inject(ProductCatalogFacade);

  protected readonly loading = this.facade.loading;
  protected readonly loadingMore = this.facade.loadingMore;
  protected readonly failed = this.facade.failed;
  protected readonly hasMore = this.facade.hasMore;
  protected readonly products = this.facade.products;
  protected readonly query = this.facade.query;
  protected readonly category = this.facade.category;
  protected readonly sort = this.facade.sort;
  protected readonly cart = this.facade.cart;
  protected readonly categories = this.facade.categories;
  protected readonly visible = this.facade.visible;
  protected readonly cartCount = this.facade.cartCount;
  protected readonly cartTotal = this.facade.cartTotal;
  protected readonly activeCategoryLabel = this.facade.activeCategoryLabel;
  protected readonly resultTitle = this.facade.resultTitle;
  protected readonly hasActiveFilters = this.facade.hasActiveFilters;
  protected readonly spotlight = this.facade.spotlight;
  protected readonly availableCount = this.facade.availableCount;
  protected readonly storeCount = this.facade.storeCount;

  protected readonly view = signal<CatalogView>('grid');

  protected readonly sortOptions: SortOption[] = [
    { key: 'recommended', label: 'Recommended' },
    { key: 'price-asc', label: 'Price: low to high' },
    { key: 'price-desc', label: 'Price: high to low' },
    { key: 'name', label: 'Name A–Z' },
  ];

  protected activeSortLabel(): string {
    return this.sortOptions.find((option) => option.key === this.sort())?.label ?? 'Recommended';
  }

  protected setView(view: CatalogView): void { this.view.set(view); }
  protected setQuery(value: string): void { this.facade.setQuery(value); }
  protected clearQuery(): void { this.facade.clearQuery(); }
  protected resetFilters(): void { this.facade.resetFilters(); }
  protected setCategory(key: string): void { this.facade.setCategory(key); }
  protected setSort(value: string): void { this.facade.setSort(value); }
  protected categoryOf(product: CatalogProduct) { return this.facade.categoryOf(product); }
  protected stockOf(product: CatalogProduct) { return this.facade.stockOf(product); }
  protected imageOf(product: CatalogProduct): string { return this.facade.imageOf(product); }
  protected hasVideo(product: CatalogProduct): boolean { return this.facade.hasVideo(product); }
  protected summaryOf(product: CatalogProduct): string { return this.facade.summaryOf(product); }
  protected outOfStock(product: CatalogProduct): boolean { return this.facade.outOfStock(product); }
  protected priced(product: CatalogProduct): boolean { return this.facade.priced(product); }
  protected quantityInCart(product: CatalogProduct): number { return this.facade.quantityInCart(product); }
  protected addToCart(product: CatalogProduct, event?: Event): void { this.facade.addToCart(product, event); }
  protected decrementInCart(product: CatalogProduct): void { this.facade.decrementInCart(product); }
  protected incrementCartLine(item: CatalogProduct): void { this.facade.incrementCartLine(item); }
  protected decrementCartLine(item: CatalogProduct): void { this.facade.decrementCartLine(item); }
  protected hideBrokenImage(event: Event): void { this.facade.hideBrokenImage(event); }
  protected scrollToCatalog(): void { this.facade.scrollToCatalog(); }
  protected goToCheckout(): void { this.facade.goToCheckout(); }
  protected loadMore(): void { this.facade.loadMore(); }
  protected load(): void { this.facade.load(); }
}
