import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ViewportScroller } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../../../core/auth/auth.service';
import { userError } from '../../../../../core/http/api-error';
import { StoreService } from '../../../../../core/store/store.service';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';
import { GetProductService } from '../../get-product.service';
import { ProductInterface, ProductService } from '../../monthly-purchase.service';
import {
  isOutOfStock,
  isPriced,
  productBenefits,
  productCategory,
  productDeliveryNote,
  productDescription,
  productHasVideo,
  productHowToUse,
  productImage,
  productMedia,
  productRichText,
  productSummary,
  stockLabel,
} from '../../product-display';

/** Shared product detail state and cart actions. */
@Injectable()
export class ProductPageFacade {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productsApi = inject(ProductService);
  private readonly cartApi = inject(GetProductService);
  private readonly storesApi = inject(StoreService);
  private readonly auth = inject(AuthService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewport = inject(ViewportScroller);

  readonly product = signal<ProductInterface | null>(null);
  readonly related = signal<ProductInterface[]>([]);
  readonly quantity = signal(1);
  readonly loading = signal(true);
  readonly failed = signal(false);
  private started = false;
  private loadToken = 0;

  readonly cart = toSignal(this.cartApi.cart$, {
    initialValue: [] as ProductInterface[],
  });

  readonly gallery = computed(() => {
    const product = this.product();
    return product ? productMedia(product) : [];
  });

  readonly category = computed(() => {
    const product = this.product();
    return product ? productCategory(product) : { key: '', label: 'Product' };
  });

  readonly stock = computed(() => {
    const product = this.product();
    return product ? stockLabel(product) : { state: 'out' as const, label: '', tone: 'neutral' };
  });

  readonly benefits = computed(() => {
    const product = this.product();
    return product ? productBenefits(product) : [];
  });

  readonly summary = computed(() => {
    const product = this.product();
    return product ? productSummary(product) : '';
  });

  readonly description = computed(() => {
    const product = this.product();
    return product ? productDescription(product) : '';
  });

  readonly howToUse = computed(() => {
    const product = this.product();
    return product ? productRichText(productHowToUse(product)) : '';
  });

  readonly deliveryNote = computed(() => {
    const product = this.product();
    return product ? productRichText(productDeliveryNote(product)) : '';
  });

  readonly maxQuantity = computed(() => {
    const product = this.product();
    const stock = product?.stock;
    if (typeof stock === 'number' && Number.isFinite(stock) && stock > 0) {
      return Math.max(Math.min(Math.floor(stock), 20), 1);
    }
    return 20;
  });

  readonly priced = computed(() => {
    const product = this.product();
    return product ? isPriced(product) : false;
  });

  readonly canBuy = computed(() => {
    const product = this.product();
    return !!product && isPriced(product) && !isOutOfStock(product);
  });

  readonly addedQuantity = computed(() => {
    const product = this.product();
    if (!product) return 0;
    return this.cart().find((item) => (
      item._id === product._id && (item.saleMode ?? 'personal') === 'personal'
    ))?.quantity ?? 0;
  });

  readonly cartCount = computed(() => (
    this.cart().reduce((total, item) => total + (item.quantity ?? 1), 0)
  ));

  readonly isPartner = computed(() => {
    const user = this.auth.currentUser();
    if (!user || user.capabilities?.suspended) return false;
    if (user.capabilities?.canBuyResale === true) return true;
    return (user.kycStatus ?? 'not_started') === 'verified';
  });

  readonly listingPrice = signal<number | null>(null);
  readonly listingBusy = signal(false);

  readonly canListInStore = computed(() => {
    const product = this.product();
    const user = this.auth.currentUser();
    if (!product || !user || user.capabilities?.suspended) return false;
    if (user.capabilities?.canOpenStore === false) return false;
    if ((user.capabilities?.canOpenStore !== true)
      && (user.kycStatus ?? 'not_started') !== 'verified') return false;
    if (product.supplier?.type !== 'partner') return false;
    if (!product.supplier?.id) return false;
    return product.approvalStatus === undefined || product.approvalStatus === 'approved';
  });

  setListingPrice(value: unknown): void {
    const price = Number(value);
    this.listingPrice.set(Number.isFinite(price) && price > 0 ? price : null);
  }

  listInStore(): void {
    const product = this.product();
    const price = this.listingPrice();
    if (!product || !price || this.listingBusy()) return;
    this.listingBusy.set(true);
    this.storesApi.createPartnerListing({
      productId: product._id,
      retailPrice: price,
      stock: typeof product.stock === 'number' ? Math.max(product.stock, 0) : 100,
    }).subscribe({
      next: () => {
        this.listingBusy.set(false);
        this.ui.success('Product added to your store. Publish the listing in My store.');
      },
      error: (err) => {
        this.listingBusy.set(false);
        this.ui.info(userError(err));
      },
    });
  }

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    // The related-products links reuse this route, so watch the id instead of
    // loading only the first snapshot. Otherwise the URL changes but the page
    // keeps showing the previous product.
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id');
        if (!id) {
          this.loading.set(false);
          this.failed.set(true);
          return;
        }
        this.load(id);
      });
  }

  outOfStock(product: ProductInterface): boolean {
    return isOutOfStock(product);
  }

  categoryOf(product: ProductInterface) {
    return productCategory(product);
  }

  pricedItem(product: ProductInterface): boolean {
    return isPriced(product);
  }

  imageOf(product: ProductInterface): string {
    return productImage(product);
  }

  hasVideo(product: ProductInterface): boolean {
    return productHasVideo(product);
  }

  load(id: string): void {
    const token = ++this.loadToken;
    this.loading.set(true);
    this.failed.set(false);

    this.productsApi.getProduct(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (token !== this.loadToken) return;
          const product = response.data ?? null;
          if (!product) {
            this.failed.set(true);
            this.loading.set(false);
            return;
          }
          this.showProduct(product);
        },
        error: () => {
          if (token !== this.loadToken) return;
          this.loadFromCatalog(id, token);
        },
      });
  }

  retry(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.load(id);
  }

  increment(): void {
    this.quantity.update((value) => Math.min(value + 1, this.maxQuantity()));
  }

  decrement(): void {
    this.quantity.update((value) => Math.max(value - 1, 1));
  }

  addToCart(goToCheckout = false): void {
    const product = this.product();
    if (!product) return;

    if (!isPriced(product)) {
      this.ui.info('This product is price-on-request. Contact support for the current price.');
      return;
    }

    if (isOutOfStock(product)) return;

    const quantity = Math.max(Math.min(this.quantity(), this.maxQuantity()), 1);
    this.cartApi.addToCart({ ...product, saleMode: 'personal' }, quantity);
    this.ui.success(`${quantity} × ${product.name} added to your cart.`);

    if (goToCheckout) void this.router.navigate(['/dashboard/checkout']);
  }

  buyNow(): void {
    this.addToCart(true);
  }

  goToCheckout(): void {
    void this.router.navigate(['/dashboard/checkout']);
  }

  share(): void {
    const url = window.location.href;
    const done = () => this.ui.success('Product link copied. Share it anywhere.');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done, done);
    } else {
      done();
    }
  }

  hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }

  private loadFromCatalog(id: string, token: number): void {
    this.productsApi.getAllProducts()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (token !== this.loadToken) return;
          const product = (response.data ?? []).find((item) => item._id === id) ?? null;
          if (!product) {
            this.failed.set(true);
            this.loading.set(false);
            return;
          }
          this.showProduct(product);
        },
        error: () => {
          if (token !== this.loadToken) return;
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  private showProduct(product: ProductInterface): void {
    this.product.set(product);
    this.quantity.set(1);
    this.listingPrice.set(null);
    this.loading.set(false);
    this.failed.set(false);
    this.loadRelated(product);
    this.viewport.scrollToPosition([0, 0]);
  }

  private loadRelated(product: ProductInterface): void {
    const productId = product._id;
    this.productsApi.getAllProducts()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (this.product()?._id !== productId) return;
          const others = (response.data ?? []).filter((item) => item._id !== product._id);
          const category = productCategory(product).key;
          const sameCategory = others.filter((item) => productCategory(item).key === category);
          this.related.set((sameCategory.length > 0 ? sameCategory : others).slice(0, 4));
        },
        error: () => {
          if (this.product()?._id !== productId) return;
          this.related.set([]);
        },
      });
  }
}
