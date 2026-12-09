import { DestroyRef, Directive, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize, map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { SeoService } from '../../_common/services/seo.service';
import { StoreProductPublic, StorePublic } from '../store.models';
import {
  StoreService,
  storeAssetUrl,
  storeError,
  storeProductCover,
} from '../store.service';

/** A product surfaced on the landing page, paired with the store that sells it. */
export interface StoreHomeFeaturedProduct {
  store: StorePublic;
  product: StoreProductPublic;
}

export interface StoreHomeCategory {
  label: string;
  value: string;
  icon: string;
  note: string;
}

const HOME_CATEGORIES: StoreHomeCategory[] = [
  { label: 'Wellness drinks', value: 'Wellness drinks', icon: 'local_drink', note: 'Hydration and daily rituals' },
  { label: 'Personal care', value: 'Personal care', icon: 'spa', note: 'Skin, scent and self-care' },
  { label: 'Wellness tech', value: 'Wellness tech', icon: 'devices', note: 'Smart tools for better days' },
  { label: 'Family health', value: 'Family health', icon: 'family_restroom', note: 'Everyday care for the home' },
  { label: 'Style & scent', value: 'Style & scent', icon: 'checkroom', note: 'Fashion and signature fragrance' },
  { label: 'Essentials', value: 'Essentials', icon: 'shopping_basket', note: 'The things you reach for daily' },
];

/**
 * Shared storefront landing state for the desktop marketplace and the native
 * mobile shop. Both surfaces own their layout; this layer owns data, search,
 * category filtering and the featured-product rail.
 */
@Directive()
export abstract class StoreHomeBase implements OnInit {
  private readonly storesApi = inject(StoreService);
  private readonly seo = inject(SeoService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly naira = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  });

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly stores = signal<StorePublic[]>([]);
  protected readonly products = signal<StoreHomeFeaturedProduct[]>([]);
  protected readonly productsLoading = signal(false);
  protected readonly searchQuery = signal('');
  protected readonly activeCategory = signal('all');
  protected readonly categories = HOME_CATEGORIES;
  protected readonly platformUrl = String((environment as { platformUrl?: string }).platformUrl ?? '')
    .replace(/\/+$/, '');

  protected readonly filteredStores = computed(() => {
    const category = this.activeCategory();
    if (category === 'all') return this.stores();
    return this.stores().filter((store) => (store.categories ?? [])
      .some((value) => value.toLowerCase() === category.toLowerCase()));
  });
  protected readonly storeCount = computed(() => this.stores().length);
  protected readonly productCount = computed(() => this.stores()
    .reduce((total, store) => total + Number(store.productCount ?? 0), 0));
  protected readonly heroStore = computed(() => this.stores()[0] ?? null);
  protected readonly heroProduct = computed(() => this.products()[0] ?? null);
  protected readonly featuredProducts = computed(() => this.products().slice(0, 8));
  protected readonly activeCategoryLabel = computed(() => {
    const value = this.activeCategory();
    return value === 'all' ? 'All stores' : this.categories.find((item) => item.value === value)?.label ?? value;
  });

  ngOnInit(): void {
    this.seo.setPage({
      title: 'MarketSpase Store | Shop independent partner stores',
      description: 'Discover trusted products from independent MarketSpase partners. Shop directly from real people.',
      path: '/',
    });
    this.loadStores();
  }

  protected setSearch(value: unknown): void {
    this.searchQuery.set(String(value ?? ''));
  }

  protected submitSearch(event?: Event): void {
    event?.preventDefault();
    const q = this.searchQuery().trim();
    this.router.navigate(['/stores'], { queryParams: q ? { q } : {} });
  }

  protected selectCategory(value: string): void {
    this.activeCategory.set(value);
  }

  protected resetCategory(): void {
    this.activeCategory.set('all');
  }

  protected storeImage(store: StorePublic | null | undefined): string {
    return storeAssetUrl(store?.banner || store?.logo || '');
  }

  protected logoImage(store: StorePublic | null | undefined): string {
    return storeAssetUrl(store?.logo || '');
  }

  protected productImage(product: StoreProductPublic | null | undefined): string {
    return storeProductCover(product);
  }

  protected money(value: number | null | undefined): string {
    return this.naira.format(Number(value) || 0);
  }

  protected initials(store: StorePublic | null | undefined): string {
    return String(store?.name || store?.slug || 'S').trim().slice(0, 1).toUpperCase();
  }

  protected categoriesFor(store: StorePublic): string[] {
    return (store.categories ?? []).filter(Boolean).slice(0, 2);
  }

  private loadStores(): void {
    this.loading.set(true);
    this.error.set(null);
    this.storesApi.listStores('', { limit: 24, ...this.locationParams() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const rows = response.data ?? [];
          this.stores.set(rows);
          this.loading.set(false);
          this.loadFeaturedProducts(rows);
        },
        error: (err: unknown) => {
          this.error.set(storeError(err));
          this.loading.set(false);
          this.productsLoading.set(false);
        },
      });
  }

  private locationParams(): { state?: string; city?: string } {
    if (typeof window === 'undefined') return {};
    const params = new URLSearchParams(window.location.search);
    return {
      state: params.get('state') || window.localStorage.getItem('ms_store_state') || undefined,
      city: params.get('city') || window.localStorage.getItem('ms_store_city') || undefined,
    };
  }

  private loadFeaturedProducts(stores: StorePublic[]): void {
    const targets = stores
      .filter((store) => Number(store.productCount ?? 0) > 0)
      .slice(0, 6);
    if (targets.length === 0) {
      this.products.set([]);
      return;
    }

    this.productsLoading.set(true);
    forkJoin(targets.map((store) => this.storesApi.getStore(store.slug).pipe(
      map((response) => (response.data?.products ?? []).map((product) => ({ store, product }))),
      catchError(() => of([] as StoreHomeFeaturedProduct[])),
    )))
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.productsLoading.set(false)),
      )
      .subscribe((groups) => {
        this.products.set(groups.flat().slice(0, 12));
      });
  }
}
