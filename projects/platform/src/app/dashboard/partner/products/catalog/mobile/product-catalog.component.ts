import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { MobileStickyActionComponent } from '@marketspase/shared/ui/mobile-sticky-action/mobile-sticky-action.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ProductCatalogFacade } from '../state/product-catalog.facade';

interface SortOption {
  key: string;
  label: string;
}

/**
 * @title Product catalog — native mobile store.
 *
 * A storefront hero, pill search and sort, category chips, compact product
 * cards with quick add, persistent cart access and a cart bar only when the
 * cart has items. Desktop keeps its own catalog layout.
 */
@Component({
  selector: 'async-product-catalog-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    MobileStickyActionComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './product-catalog.component.html',
  styleUrls: ['./product-catalog.component.scss'],
})
export class ProductCatalogMobileComponent {
  protected readonly vm = inject(ProductCatalogFacade);

  protected readonly sortOptions: SortOption[] = [
    { key: 'recommended', label: 'Recommended' },
    { key: 'price-asc', label: 'Price: low to high' },
    { key: 'price-desc', label: 'Price: high to low' },
    { key: 'name', label: 'Name A–Z' },
  ];
}
