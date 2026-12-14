import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { SeoService } from '../../_common/services/seo.service';
import { StoreProductSearchResult } from '../store.models';
import { StoreService, storeError, storeProductImage } from '../store.service';

const FALLBACK_CATEGORIES = [
  'Wellness drinks',
  'Personal care',
  'Wellness tech',
  'Family health',
  'Apparel',
  'Essentials',
];

@Component({
  selector: 'async-store-shop',
  templateUrl: './store-shop.component.html',
  styleUrls: ['./store-shop.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, MatIconModule, RouterModule],
})
export class StoreShopComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly storesApi = inject(StoreService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly categories = signal<string[]>(FALLBACK_CATEGORIES);
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly products = signal<StoreProductSearchResult[]>([]);
  protected readonly query = signal('');
  protected readonly category = signal('');
  protected readonly minPrice = signal('');
  protected readonly maxPrice = signal('');
  protected readonly minRating = signal('');
  protected readonly sort = signal<'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'rating'>('relevance');
  protected readonly categoryCounts = signal<Record<string, number>>({});
  protected readonly didYouMean = signal('');
  protected readonly hasMore = signal(false);
  protected readonly resultCount = signal(0);
  private nextCursor: string | null = null;

  protected readonly activeFilterCount = computed(
    () => (this.query().trim() ? 1 : 0)
      + (this.category() ? 1 : 0)
      + (this.minPrice().trim() ? 1 : 0)
      + (this.maxPrice().trim() ? 1 : 0)
      + (this.minRating() ? 1 : 0),
  );

  ngOnInit(): void {
    this.seo.setPage({
      title: 'Shop products | MarketSpase Store',
      description: 'Search products from independent MarketSpase partner stores. Compare price, delivery and ratings.',
      path: '/shop',
    });
    const params = this.route.snapshot.queryParamMap;
    this.query.set(params.get('q') ?? '');
    this.category.set(params.get('category') ?? '');
    this.minPrice.set(params.get('minPrice') ?? '');
    this.maxPrice.set(params.get('maxPrice') ?? '');
    this.minRating.set(params.get('minRating') ?? '');
    const sort = params.get('sort');
    if (sort === 'newest' || sort === 'price_asc' || sort === 'price_desc' || sort === 'rating') {
      this.sort.set(sort);
    }
    this.loadCategories();
    this.load();
  }

  private loadCategories(): void {
    this.storesApi.productCategories()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (response.data?.length) this.categories.set(response.data);
        },
        error: () => { /* keep the fallback list */ },
      });
  }

  protected setQuery(value: unknown): void {
    this.query.set(String(value ?? ''));
  }

  protected setCategory(value: string): void {
    this.category.set(this.category() === value ? '' : value);
    this.syncUrl();
    this.load();
  }

  protected setSort(value: string): void {
    this.sort.set(
      value === 'newest' || value === 'price_asc' || value === 'price_desc' || value === 'rating'
        ? value
        : 'relevance',
    );
    this.syncUrl();
    this.load();
  }

  protected setPriceFilter(field: 'minPrice' | 'maxPrice', value: unknown): void {
    const clean = String(value ?? '').replace(/[^\d.]/g, '');
    if (field === 'minPrice') this.minPrice.set(clean);
    else this.maxPrice.set(clean);
  }

  protected setRating(value: string): void {
    this.minRating.set(value);
    this.syncUrl();
    this.load();
  }

  protected applyFilters(): void {
    this.syncUrl();
    this.load();
  }

  protected useSuggestion(value: string): void {
    this.query.set(value);
    this.syncUrl();
    this.load();
  }

  protected search(event?: Event): void {
    event?.preventDefault();
    this.syncUrl();
    this.load();
  }

  protected clear(): void {
    this.query.set('');
    this.category.set('');
    this.minPrice.set('');
    this.maxPrice.set('');
    this.minRating.set('');
    this.sort.set('relevance');
    this.syncUrl();
    this.load();
  }

  protected loadMore(): void {
    if (!this.nextCursor || this.loadingMore()) return;
    this.loadingMore.set(true);
    this.storesApi.searchProducts({
      q: this.query(),
      category: this.category(),
      minPrice: this.minPrice().trim() ? Number(this.minPrice()) : null,
      maxPrice: this.maxPrice().trim() ? Number(this.maxPrice()) : null,
      minRating: this.minRating() ? Number(this.minRating()) : null,
      sort: this.sort(),
      cursor: this.nextCursor,
      limit: 24,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.products.update((rows) => [...rows, ...(response.data ?? [])]);
        this.resultCount.update((count) => count + (response.data?.length ?? 0));
        this.nextCursor = response.meta?.nextCursor ?? null;
        this.hasMore.set(response.meta?.hasMore === true);
        this.loadingMore.set(false);
      },
      error: (err: unknown) => {
        this.error.set(storeError(err));
        this.loadingMore.set(false);
      },
    });
  }

  protected image(product: StoreProductSearchResult): string {
    return storeProductImage(product.image);
  }

  protected hasSale(product: StoreProductSearchResult): boolean {
    return Number(product.compareAtPrice) > Number(product.retailPrice);
  }

  protected discount(product: StoreProductSearchResult): number {
    if (!this.hasSale(product)) return 0;
    return Math.round(((product.compareAtPrice - product.retailPrice) / product.compareAtPrice) * 100);
  }

  protected deliveryLabel(product: StoreProductSearchResult): string {
    const store = product.store;
    if (store.freeDeliveryThreshold > 0 && product.retailPrice >= store.freeDeliveryThreshold) {
      return 'Free delivery';
    }
    if (store.deliveryFee <= 0) return 'Delivery included';
    return `Delivery from ${this.naira(store.deliveryFee)}`;
  }

  private naira(value: number): string {
    return `₦${Number(value || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }

  private syncUrl(): void {
    void this.router.navigate(['/shop'], {
      queryParams: {
        q: this.query().trim() || null,
        category: this.category() || null,
        minPrice: this.minPrice().trim() || null,
        maxPrice: this.maxPrice().trim() || null,
        minRating: this.minRating() || null,
        sort: this.sort() === 'relevance' ? null : this.sort(),
      },
      replaceUrl: true,
    });
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.nextCursor = null;
    this.storesApi.searchProducts({
      q: this.query(),
      category: this.category(),
      minPrice: this.minPrice().trim() ? Number(this.minPrice()) : null,
      maxPrice: this.maxPrice().trim() ? Number(this.maxPrice()) : null,
      minRating: this.minRating() ? Number(this.minRating()) : null,
      sort: this.sort(),
      limit: 24,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.products.set(response.data ?? []);
        this.resultCount.set(response.data?.length ?? 0);
        this.nextCursor = response.meta?.nextCursor ?? null;
        this.hasMore.set(response.meta?.hasMore === true);
        const facets = response.meta?.facets?.categories ?? [];
        this.categoryCounts.set(Object.fromEntries(facets.map((entry) => [entry.value, entry.count])));
        this.didYouMean.set(response.meta?.didYouMean ?? '');
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(storeError(err));
        this.loading.set(false);
      },
    });
  }
}
