import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MyStoreFacade } from '../state/my-store.facade';
import { StoreVariantsEditorComponent } from '../components/store-variants-editor.component';

type ListingFilter = 'all' | 'published' | 'paused' | 'draft';

/** Desktop listings workspace with search, status filters and inline pricing. */
@Component({
  selector: 'async-store-listings-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatButtonModule, MatIconModule, RouterModule, StoreVariantsEditorComponent],
  templateUrl: './store-listings.component.html',
  styleUrls: ['./store-listings.component.scss'],
})
export class StoreListingsDesktopComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly products = this.facade.products;
  protected readonly counts = this.facade.counts;
  protected readonly busyId = this.facade.busyId;
  protected readonly bulkBusy = this.facade.bulkBusy;

  protected readonly query = signal('');
  protected readonly statusFilter = signal<ListingFilter>('all');
  protected readonly variantProduct = signal<Parameters<MyStoreFacade['priceFor']>[0] | null>(null);

  protected readonly filteredProducts = computed(() => {
    const query = this.query().trim().toLowerCase();
    const filter = this.statusFilter();
    return this.products().filter((product) => {
      if (filter !== 'all' && product.status !== filter) return false;
      if (!query) return true;
      return `${product.name ?? ''} ${product.category ?? ''} ${product.shortDesc ?? ''}`
        .toLowerCase()
        .includes(query);
    });
  });

  protected readonly filterOptions = computed(() => [
    { key: 'all' as const, label: 'All', count: this.products().length },
    { key: 'published' as const, label: 'Live', count: this.counts().published },
    { key: 'paused' as const, label: 'Paused', count: this.counts().paused },
    { key: 'draft' as const, label: 'Draft', count: this.counts().draft },
  ]);

  protected readonly hasFilters = computed(() => (
    this.statusFilter() !== 'all' || !!this.query().trim()
  ));

  protected setQuery(value: string): void { this.query.set(value); }
  protected clearQuery(): void { this.query.set(''); }
  protected setFilter(filter: ListingFilter): void { this.statusFilter.set(filter); }
  protected resetFilters(): void { this.query.set(''); this.statusFilter.set('all'); }
  protected priceFor(product: Parameters<MyStoreFacade['priceFor']>[0]): string { return this.facade.priceFor(product); }
  protected setPrice(id: string, value: unknown): void { this.facade.setPrice(id, value); }
  protected compareAtFor(product: Parameters<MyStoreFacade['compareAtFor']>[0]): string { return this.facade.compareAtFor(product); }
  protected setCompareAt(id: string, value: unknown): void { this.facade.setCompareAt(id, value); }
  protected stockFor(product: Parameters<MyStoreFacade['stockFor']>[0]): string { return this.facade.stockFor(product); }
  protected setStock(id: string, value: unknown): void { this.facade.setStock(id, value); }
  protected lowStockFor(product: Parameters<MyStoreFacade['lowStockFor']>[0]): string { return this.facade.lowStockFor(product); }
  protected setLowStock(id: string, value: unknown): void { this.facade.setLowStock(id, value); }
  protected saveLowStock(product: Parameters<MyStoreFacade['saveLowStock']>[0]): void { this.facade.saveLowStock(product); }
  protected saveListing(product: Parameters<MyStoreFacade['saveListing']>[0]): void { this.facade.saveListing(product); }
  protected saveStock(product: Parameters<MyStoreFacade['saveStock']>[0]): void { this.facade.saveStock(product); }
  protected deleteListing(product: Parameters<MyStoreFacade['deleteListing']>[0]): void { this.facade.deleteListing(product); }
  protected toggleListing(product: Parameters<MyStoreFacade['toggleListing']>[0]): void { this.facade.toggleListing(product); }
  protected shareListing(product: Parameters<MyStoreFacade['shareListing']>[0]): void { void this.facade.shareListing(product); }
  protected statusLabel(status: string): string { return this.facade.statusLabel(status); }
  protected imageUrl(image: string): string { return this.facade.imageUrl(image); }
  protected setTab(tab: Parameters<MyStoreFacade['setTab']>[0]): void { this.facade.setTab(tab); }
  protected openVariants(product: Parameters<MyStoreFacade['priceFor']>[0]): void { this.variantProduct.set(product); }
  protected closeVariants(): void { this.variantProduct.set(null); }
  protected variantsSaved(): void { this.variantProduct.set(null); this.facade.reload(); }
  protected exportProductsCsv(): void { this.facade.exportProductsCsv(); }
  protected importProductsCsv(event: Event): void { this.facade.importProductsCsv(event); }

  protected tone(status: string): string {
    if (status === 'published') return 'ok';
    if (status === 'paused') return 'warn';
    return 'neutral';
  }
}
