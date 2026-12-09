import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';
import { GetProductService } from '../../get-product.service';
import { ProductInterface, ProductService } from '../../monthly-purchase.service';
import {
  CATEGORY_ORDER,
  isOutOfStock,
  isPriced,
  productCategory,
  productHasVideo,
  productImage,
  productPrice,
  productSummary,
  stockLabel,
} from '../../product-display';

type SortKey = 'recommended' | 'price-asc' | 'price-desc' | 'name';

/** Shared product catalog state, filters and cart actions. */
@Injectable()
export class ProductCatalogFacade {
  private readonly productsApi = inject(ProductService);
  private readonly cartApi = inject(GetProductService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly failed = signal(false);
  readonly hasMore = signal(false);
  readonly products = signal<ProductInterface[]>([]);
  private readonly catalog = signal<ProductInterface[]>([]);
  private readonly storefront = computed(() => (
    this.catalog().length > 0 ? this.catalog() : this.products()
  ));
  readonly query = signal('');
  readonly category = signal('all');
  readonly sort = signal<SortKey>('recommended');
  private nextSkip = 0;
  private loadToken = 0;
  private readonly search$ = new Subject<string>();

  readonly cart = toSignal(this.cartApi.cart$, {
    initialValue: [] as ProductInterface[],
  });

  readonly categories = computed(() => {
    const counts = new Map<string, { key: string; label: string; count: number }>();
    const source = this.storefront();
    for (const product of source) {
      const category = productCategory(product);
      const row = counts.get(category.key) ?? { ...category, count: 0 };
      row.count += 1;
      counts.set(category.key, row);
    }

    const ordered = [...counts.values()].sort((a, b) => {
      const aIndex = CATEGORY_ORDER.indexOf(a.key);
      const bIndex = CATEGORY_ORDER.indexOf(b.key);
      return (aIndex < 0 ? 99 : aIndex) - (bIndex < 0 ? 99 : bIndex)
        || a.label.localeCompare(b.label);
    });

    return [
      { key: 'all', label: 'All products', count: source.length },
      ...ordered,
    ];
  });

  readonly visible = computed(() => {
    const query = this.query().trim().toLowerCase();
    const category = this.category();

    const filtered = this.products().filter((product) => {
      if (category !== 'all' && productCategory(product).key !== category) return false;
      if (!query) return true;
      const haystack = `${product.name ?? ''} ${product.shortDesc ?? ''} ${product.desc ?? ''} ${product.category ?? ''} ${product.sku ?? ''}`
        .toLowerCase();
      return haystack.includes(query);
    });

    return this.sortProducts(filtered, this.sort());
  });

  readonly cartCount = computed(() => (
    this.cart().reduce((total, item) => total + (item.quantity ?? 1), 0)
  ));

  readonly cartTotal = computed(() => (
    this.cart().reduce((total, item) => total + productPrice(item) * (item.quantity ?? 1), 0)
  ));

  readonly quantitiesInCart = computed(() => {
    const map = new Map<string, number>();
    for (const item of this.cart()) {
      map.set(`${item._id}:${item.saleMode ?? 'personal'}`, item.quantity ?? 1);
    }
    return map;
  });

  readonly activeCategoryLabel = computed(() => (
    this.categories().find((category) => category.key === this.category())?.label ?? 'Products'
  ));

  readonly hasActiveFilters = computed(() => (
    !!this.query().trim() || this.category() !== 'all'
  ));

  readonly spotlight = computed(() => {
    const rows = this.storefront();
    return rows.find((product) => product.featured) ?? rows[0] ?? null;
  });

  readonly availableCount = computed(() => (
    this.storefront().filter((product) => !isOutOfStock(product)).length
  ));

  readonly storeCount = computed(() => this.storefront().length);

  readonly resultTitle = computed(() => {
    if (this.query().trim()) return `Results for “${this.query().trim()}”`;
    return this.category() === 'all' ? 'Everything in the shop' : this.activeCategoryLabel();
  });

  constructor() {
    this.search$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.load());
    this.load();
  }

  load(): void {
    const token = ++this.loadToken;
    this.loading.set(true);
    this.failed.set(false);
    this.nextSkip = 0;

    this.productsApi.getAllProducts({ limit: 60, skip: 0, q: this.query(), ...this.locationParams() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (token !== this.loadToken) return;
          const rows = (response.data ?? []).filter((product) => product.status !== 'inactive' && product.status !== 'archived');
          this.products.set(rows);
          if (!this.query().trim()) this.catalog.set(rows);
          this.nextSkip = response.data?.length ?? rows.length;
          this.hasMore.set(response.meta?.hasMore === true);
          this.loading.set(false);
        },
        error: () => {
          if (token !== this.loadToken) return;
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  loadMore(): void {
    if (this.loadingMore() || !this.hasMore()) return;
    const token = this.loadToken;
    this.loadingMore.set(true);
    this.productsApi.getAllProducts({ limit: 60, skip: this.nextSkip, q: this.query(), ...this.locationParams() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (token !== this.loadToken) return;
          const rows = (response.data ?? []).filter((product) => product.status !== 'inactive' && product.status !== 'archived');
          const seen = new Set(this.products().map((product) => product._id));
          this.products.update((current) => [...current, ...rows.filter((product) => !seen.has(product._id))]);
          if (!this.query().trim()) this.catalog.set(this.products());
          this.nextSkip += response.data?.length ?? rows.length;
          this.hasMore.set(response.meta?.hasMore === true);
          this.loadingMore.set(false);
        },
        error: () => {
          if (token !== this.loadToken) return;
          this.loadingMore.set(false);
        },
      });
  }

  setQuery(value: string): void {
    const next = String(value ?? '');
    this.query.set(next);
    this.search$.next(next.trim());
  }

  clearQuery(): void {
    if (!this.query()) return;
    this.query.set('');
    this.load();
  }

  resetFilters(): void {
    this.query.set('');
    this.category.set('all');
    this.sort.set('recommended');
    this.load();
  }

  setCategory(key: string): void {
    this.category.set(key);
  }

  setSort(value: string): void {
    this.sort.set(String(value ?? 'recommended') as SortKey);
  }

  categoryOf(product: ProductInterface) {
    return productCategory(product);
  }

  stockOf(product: ProductInterface) {
    return stockLabel(product);
  }

  imageOf(product: ProductInterface): string {
    return productImage(product);
  }

  hasVideo(product: ProductInterface): boolean {
    return productHasVideo(product);
  }

  summaryOf(product: ProductInterface): string {
    return productSummary(product);
  }

  outOfStock(product: ProductInterface): boolean {
    return isOutOfStock(product);
  }

  priced(product: ProductInterface): boolean {
    return isPriced(product);
  }

  priceOf(product: ProductInterface): number {
    return productPrice(product);
  }

  quantityInCart(product: ProductInterface): number {
    return this.quantitiesInCart().get(`${product._id}:personal`) ?? 0;
  }

  addToCart(product: ProductInterface, event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();

    if (!isPriced(product)) {
      this.ui.info('This product is price-on-request. Contact support for the current price.');
      return;
    }

    if (isOutOfStock(product)) {
      this.ui.info('This product is currently out of stock.');
      return;
    }

    this.cartApi.addToCart({ ...product, saleMode: 'personal' });
    this.ui.success(`${product.name} added to your cart.`);
  }

  incrementCartLine(item: ProductInterface): void {
    this.cartApi.addToCart({ ...item, saleMode: item.saleMode ?? 'personal' });
  }

  decrementCartLine(item: ProductInterface): void {
    const key = `${item._id}:${item.saleMode ?? 'personal'}`;
    const cart = this.cartApi.getCart();
    const line = cart.find((entry) => `${entry._id}:${entry.saleMode ?? 'personal'}` === key);
    if (!line) return;

    const quantity = line.quantity ?? 1;
    if (quantity <= 1) {
      this.cartApi.updateCart(cart.filter((entry) => `${entry._id}:${entry.saleMode ?? 'personal'}` !== key));
      return;
    }

    this.cartApi.updateCart(cart.map((entry) => (
      `${entry._id}:${entry.saleMode ?? 'personal'}` === key
        ? { ...entry, quantity: quantity - 1 }
        : entry
    )));
  }

  decrementInCart(product: ProductInterface): void {
    this.decrementCartLine({ ...product, saleMode: 'personal' });
  }

  hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }

  scrollToCatalog(): void {
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  goToCheckout(): void {
    if (this.cartCount() === 0) return;
    void this.router.navigate(['/dashboard/checkout']);
  }

  private locationParams(): { state?: string; city?: string } {
    const address = (this.auth.currentUser() as any)?.address;
    return {
      state: String(address?.state ?? '').trim() || undefined,
      city: String(address?.city ?? '').trim() || undefined,
    };
  }

  private sortProducts(products: ProductInterface[], sort: SortKey): ProductInterface[] {
    const copy = [...products];

    if (sort === 'price-asc') {
      copy.sort((a, b) => productPrice(a) - productPrice(b));
    } else if (sort === 'price-desc') {
      copy.sort((a, b) => productPrice(b) - productPrice(a));
    } else if (sort === 'name') {
      copy.sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')));
    } else {
      copy.sort((a, b) => (
        (isPriced(b) ? 1 : 0) - (isPriced(a) ? 1 : 0)
        || (b.featured ? 1 : 0) - (a.featured ? 1 : 0)
        || (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0)
        || String(a.name ?? '').localeCompare(String(b.name ?? ''))
      ));
    }

    return copy;
  }
}
