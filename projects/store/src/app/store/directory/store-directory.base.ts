import { DestroyRef, Directive, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { SeoService } from '../../_common/services/seo.service';
import { suggestClosest } from '@marketspase/shared/core/ui/text-suggestions';
import { environment } from '../../../environments/environment';
import { StorePublic } from '../store.models';
import { StoreService, storeAssetUrl, storeError } from '../store.service';

export type StoreDirectorySort = 'recommended' | 'products' | 'name';

export interface StoreDirectoryCategory {
  label: string;
  count: number;
}

/**
 * Shared store-directory state for the desktop explorer and the native mobile
 * store finder. Search is server-backed; category and sort refine the loaded
 * page in place. Cursor pagination and suggestions stay intact.
 */
@Directive()
export abstract class StoreDirectoryBase implements OnInit {
  private readonly storesApi = inject(StoreService);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly naira = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  });

  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly stores = signal<StorePublic[]>([]);
  protected readonly catalogue = signal<StorePublic[]>([]);
  protected readonly suggestions = signal<string[]>([]);
  protected readonly hasMore = signal(false);
  protected readonly query = signal('');
  protected readonly category = signal('all');
  protected readonly sort = signal<StoreDirectorySort>('recommended');
  protected readonly locationState = signal(this.readStored('ms_store_state'));
  protected readonly locationCity = signal(this.readStored('ms_store_city'));
  protected readonly categories = computed<StoreDirectoryCategory[]>(() => {
    const counts = new Map<string, number>();
    for (const store of this.stores()) {
      for (const value of store.categories ?? []) {
        const label = String(value ?? '').trim();
        if (!label) continue;
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => a.label.localeCompare(b.label));
  });
  protected readonly filteredStores = computed(() => {
    const category = this.category();
    const sort = this.sort();
    let rows = category === 'all'
      ? this.stores()
      : this.stores().filter((store) => (store.categories ?? [])
        .some((value) => value.toLowerCase() === category.toLowerCase()));

    if (sort === 'products') {
      rows = [...rows].sort((a, b) => Number(b.productCount ?? 0) - Number(a.productCount ?? 0)
        || a.name.localeCompare(b.name));
    } else if (sort === 'name') {
      rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
    }
    return rows;
  });
  protected readonly storeCount = computed(() => this.stores().length);
  protected readonly productCount = computed(() => this.stores()
    .reduce((total, store) => total + Number(store.productCount ?? 0), 0));
  protected readonly filteredProductCount = computed(() => this.filteredStores()
    .reduce((total, store) => total + Number(store.productCount ?? 0), 0));
  protected readonly categoryLabel = computed(() => (
    this.category() === 'all' ? 'All stores' : this.category()
  ));
  protected readonly activeFilterCount = computed(() => (
    (this.query().trim() ? 1 : 0) + (this.category() === 'all' ? 0 : 1)
  ));
  protected readonly sortOptions = [
    { value: 'recommended' as const, label: 'Recommended' },
    { value: 'products' as const, label: 'Most products' },
    { value: 'name' as const, label: 'Name A–Z' },
  ];
  protected readonly platformUrl = String((environment as { platformUrl?: string }).platformUrl ?? '')
    .replace(/\/+$/, '');

  protected readonly topStores = computed(() => this.stores().slice(0, 3));
  private nextCursor: string | null = null;

  ngOnInit(): void {
    this.seo.setPage({
      title: 'Find a store | MarketSpase Store',
      description: 'Browse independent MarketSpase partner stores and shop directly from real people.',
      path: '/stores',
    });
    const params = this.route.snapshot.queryParamMap;
    this.query.set(params.get('q') ?? '');
    const category = params.get('category') ?? 'all';
    this.category.set(category);
    if (params.get('state')) this.locationState.set(String(params.get('state')));
    if (params.get('city')) this.locationCity.set(String(params.get('city')));
    this.load();
  }

  protected setQuery(value: unknown): void {
    this.query.set(String(value ?? ''));
  }

  protected setLocationState(value: unknown): void {
    this.locationState.set(String(value ?? ''));
  }

  protected setLocationCity(value: unknown): void {
    this.locationCity.set(String(value ?? ''));
  }

  protected applyLocation(event?: Event): void {
    event?.preventDefault();
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ms_store_state', this.locationState().trim());
      window.localStorage.setItem('ms_store_city', this.locationCity().trim());
    }
    this.syncUrl();
    this.load();
  }

  private readStored(key: string): string {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(key) ?? '';
  }

  protected search(event?: Event): void {
    event?.preventDefault();
    this.category.set('all');
    this.syncUrl();
    this.load();
  }

  protected clearSearch(): void {
    this.query.set('');
    this.category.set('all');
    this.suggestions.set([]);
    this.syncUrl();
    this.load();
  }

  protected applySuggestion(value: string): void {
    this.query.set(value);
    this.category.set('all');
    this.suggestions.set([]);
    this.syncUrl();
    this.load();
  }

  protected selectCategory(value: string): void {
    this.category.set(value);
    this.syncUrl();
  }

  protected setSort(value: string): void {
    if (value === 'products' || value === 'name') {
      this.sort.set(value);
      return;
    }
    this.sort.set('recommended');
  }

  protected loadMore(): void {
    if (this.loadingMore() || !this.hasMore() || !this.nextCursor) return;
    this.loadingMore.set(true);
    this.storesApi.listStores(this.query(), { limit: 30, cursor: this.nextCursor, ...this.locationParams() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const rows = response.data ?? [];
          const seen = new Set(this.stores().map((store) => store.slug));
          const fresh = rows.filter((store) => !seen.has(store.slug));
          this.stores.update((current) => [...current, ...fresh]);
          if (!this.query().trim()) {
            this.catalogue.update((current) => [...current, ...fresh]);
          }
          this.nextCursor = response.meta?.nextCursor ?? null;
          this.hasMore.set(response.meta?.hasMore === true && Boolean(this.nextCursor));
          this.loadingMore.set(false);
        },
        error: () => this.loadingMore.set(false),
      });
  }

  protected storeImage(store: StorePublic): string {
    return storeAssetUrl(store.banner || store.logo);
  }

  protected logoImage(store: StorePublic): string {
    return storeAssetUrl(store.logo);
  }

  protected initials(store: StorePublic): string {
    return String(store.name || store.slug || 'S').trim().slice(0, 1).toUpperCase();
  }

  protected storeCategories(store: StorePublic): string[] {
    return (store.categories ?? []).filter(Boolean).slice(0, 2);
  }

  protected deliveryLabel(store: StorePublic): string {
    const fee = Number(store.deliveryFee ?? 0);
    return fee > 0 ? `${this.money(fee)} delivery` : 'Free delivery';
  }

  protected money(value: number): string {
    return this.naira.format(Number(value) || 0);
  }

  protected productLabel(store: StorePublic): string {
    const count = Number(store.productCount ?? 0);
    return `${count} ${count === 1 ? 'product' : 'products'}`;
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.suggestions.set([]);
    this.hasMore.set(false);
    this.nextCursor = null;
    this.storesApi.listStores(this.query(), { limit: 30, ...this.locationParams() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const rows = response.data ?? [];
          this.stores.set(rows);
          this.nextCursor = response.meta?.nextCursor ?? null;
          this.hasMore.set(response.meta?.hasMore === true && Boolean(this.nextCursor));
          if (!this.query().trim()) this.catalogue.set(rows);
          if (rows.length === 0 && this.query().trim()) this.buildSuggestions();
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(storeError(err));
          this.loading.set(false);
        },
      });
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: this.query().trim() || null,
        category: this.category() === 'all' ? null : this.category(),
        state: this.locationState().trim() || null,
        city: this.locationCity().trim() || null,
      },
      replaceUrl: true,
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

  private buildSuggestions(): void {
    const names = this.catalogue().map((store) => store.name).filter(Boolean);
    if (names.length > 0) {
      this.suggestions.set(suggestClosest(this.query(), names, 3));
      return;
    }
    this.storesApi.listStores('', { limit: 50, ...this.locationParams() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const rows = response.data ?? [];
          this.catalogue.set(rows);
          this.suggestions.set(suggestClosest(this.query(), rows.map((store) => store.name), 3));
        },
        error: () => undefined,
      });
  }
}
