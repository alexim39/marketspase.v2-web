import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MediaGalleryComponent } from '@marketspase/shared/ui/media-gallery/media-gallery.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ProductPageFacade } from '../state/product-page.facade';
import { ProductBuyPanelComponent } from './product-buy-panel.component';

type ProductTab = 'overview' | 'how' | 'delivery';

/**
 * Desktop product detail workspace.
 *
 * Media, purchase, product information, quick facts and related products share
 * one store surface. Mobile keeps its own native detail page.
 */
@Component({
  selector: 'async-product-page-desktop',
  templateUrl: './product-page.component.html',
  styleUrls: ['./product-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    MatButtonModule,
    MatIconModule,
    MediaGalleryComponent,
    PageSkeletonComponent,
    ProductBuyPanelComponent,
    RouterModule,
  ],
})
export class ProductPageDesktopComponent implements OnInit {
  private readonly facade = inject(ProductPageFacade);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly product = this.facade.product;
  protected readonly related = this.facade.related;
  protected readonly loading = this.facade.loading;
  protected readonly failed = this.facade.failed;
  protected readonly gallery = this.facade.gallery;
  protected readonly category = this.facade.category;
  protected readonly stock = this.facade.stock;
  protected readonly benefits = this.facade.benefits;
  protected readonly description = this.facade.description;
  protected readonly howToUse = this.facade.howToUse;
  protected readonly deliveryNote = this.facade.deliveryNote;

  protected readonly tab = signal<ProductTab>('overview');

  ngOnInit(): void {
    this.facade.ensureLoaded();
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.tab.set('overview'));
  }

  protected setTab(tab: ProductTab): void {
    this.tab.set(tab);
  }

  protected retry(): void { this.facade.retry(); }
  protected categoryOf(product: Parameters<ProductPageFacade['categoryOf']>[0]) { return this.facade.categoryOf(product); }
  protected pricedItem(product: Parameters<ProductPageFacade['pricedItem']>[0]): boolean { return this.facade.pricedItem(product); }
  protected imageOf(product: Parameters<ProductPageFacade['imageOf']>[0]): string { return this.facade.imageOf(product); }
  protected hasVideo(product: Parameters<ProductPageFacade['hasVideo']>[0]): boolean { return this.facade.hasVideo(product); }
  protected hideBrokenImage(event: Event): void { this.facade.hideBrokenImage(event); }
}
