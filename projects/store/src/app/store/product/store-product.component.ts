import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MediaGalleryComponent } from '@marketspase/shared/ui/media-gallery/media-gallery.component';
import { SeoService } from '../../_common/services/seo.service';
import { StoreProductDetail, StoreProductPublic, StoreProductReviews, StorePublic, StoreQuestion } from '../store.models';
import {
  StoreService,
  storeAssetUrl,
  storeError,
  storeProductCover,
  storeProductMedia,
} from '../store.service';
import { CartService } from '../cart/cart.service';
import { ProductShareService } from '../share/product-share.service';
import { StoreAnalyticsService } from '../analytics/store-analytics.service';

@Component({
  selector: 'async-store-product',
  templateUrl: './store-product.component.html',
  styleUrls: ['./store-product.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CurrencyPipe, DecimalPipe, MatIconModule, RouterModule, MediaGalleryComponent],
})
export class StoreProductComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly storesApi = inject(StoreService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cart = inject(CartService);
  private readonly productShare = inject(ProductShareService);
  private readonly analytics = inject(StoreAnalyticsService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<StoreProductDetail | null>(null);
  protected readonly reviews = signal<StoreProductReviews | null>(null);
  protected readonly questions = signal<StoreQuestion[]>([]);
  protected readonly questionName = signal('');
  protected readonly questionEmail = signal('');
  protected readonly questionText = signal('');
  protected readonly questionBusy = signal(false);
  protected readonly questionMessage = signal<string | null>(null);
  protected readonly questionError = signal<string | null>(null);
  protected readonly related = signal<StoreProductPublic[]>([]);
  protected readonly selectedVariantId = signal('');
  protected readonly addMessage = signal<string | null>(null);
  protected readonly differentStore = signal<string | null>(null);
  protected readonly shareMessage = signal<string | null>(null);
  protected readonly sharing = signal(false);

  protected readonly store = computed(() => this.detail()?.store ?? null);
  protected readonly product = computed(() => this.detail()?.product ?? null);
  protected readonly variants = computed(() => this.product()?.variants ?? []);
  protected readonly selectedVariant = computed(() => (
    this.variants().find((variant) => variant.id === this.selectedVariantId()) ?? null
  ));
  protected readonly firstValues = computed(() => {
    const seen = new Map<string, boolean>();
    for (const variant of this.variants()) {
      const key = variant.value;
      seen.set(key, (seen.get(key) ?? false) || variant.stock > 0);
    }
    return [...seen.entries()].map(([value, available]) => ({ value, available }));
  });
  protected readonly secondValues = computed(() => {
    const first = this.selectedVariant()?.value ?? '';
    const seen = new Map<string, boolean>();
    for (const variant of this.variants()) {
      if (first && variant.value !== first) continue;
      const key = variant.value2;
      if (!key) continue;
      seen.set(key, (seen.get(key) ?? false) || variant.stock > 0);
    }
    return [...seen.entries()].map(([value, available]) => ({ value, available }));
  });
  protected readonly media = computed(() => {
    const base = storeProductMedia(this.product());
    const variantMedia = (this.selectedVariant()?.media ?? [])
      .filter((item) => item && item.url)
      .map((item, index) => ({
        type: item.type === 'video' ? 'video' as const : 'image' as const,
        url: item.url,
        thumbnailUrl: item.thumbnailUrl || (item.type === 'video' ? '' : item.url),
        width: item.width ?? null,
        height: item.height ?? null,
        duration: item.duration ?? null,
        order: item.order ?? index,
      }));
    const seen = new Set<string>();
    return [...variantMedia, ...base].filter((item) => {
      if (!item.url || seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    }).slice(0, 6);
  });
  protected readonly displayPrice = computed(() => this.selectedVariant()?.price ?? this.product()?.retailPrice ?? 0);
  protected readonly displayCompareAt = computed(() => (
    this.selectedVariant()?.compareAtPrice ?? this.product()?.compareAtPrice ?? 0
  ));
  protected readonly displayStock = computed(() => this.selectedVariant()?.stock ?? this.product()?.stock ?? 0);
  protected readonly needsVariant = computed(() => this.variants().length > 0 && !this.selectedVariant());
  protected readonly canBuy = computed(() => (
    this.store()?.paused !== true && this.displayStock() > 0 && !this.needsVariant()
  ));

  protected selectFirst(value: string): void {
    const currentSecond = this.selectedVariant()?.value2 ?? '';
    const exact = this.variants().find(
      (variant) => variant.value === value && currentSecond
        && variant.value2 === currentSecond && variant.stock > 0,
    );
    const next = exact ?? this.variants().find((variant) => variant.value === value && variant.stock > 0)
      ?? this.variants().find((variant) => variant.value === value);
    if (next) this.selectedVariantId.set(next.id);
  }

  protected selectSecond(value: string): void {
    const first = this.selectedVariant()?.value ?? '';
    const next = this.variants().find(
      (variant) => variant.value2 === value && (!first || variant.value === first) && variant.stock > 0,
    ) ?? this.variants().find((variant) => variant.value2 === value && (!first || variant.value === first));
    if (next) this.selectedVariantId.set(next.id);
  }

  ngOnInit(): void {
    const slug = String(this.route.snapshot.paramMap.get('username') ?? '').trim();
    const productId = String(this.route.snapshot.paramMap.get('productId') ?? '').trim();
    if (!slug || !productId) {
      this.error.set('Product not found');
      this.loading.set(false);
      return;
    }
    this.load(slug, productId);
  }

  protected addToCart(goToCheckout = false): void {
    const store = this.store();
    const product = this.product();
    if (!store || !product) return;
    if (store.paused === true) {
      this.addMessage.set(store.pauseNote || 'This store is temporarily paused. Please try again later.');
      return;
    }
    if (this.variants().length > 0 && !this.selectedVariant()) {
      this.addMessage.set(`Choose a ${product.optionName || 'option'} first.`);
      return;
    }
    const variant = this.selectedVariant();
    const variantLabel = variant ? [variant.value, variant.value2].filter(Boolean).join(' / ') : '';
    const result = this.cart.addItem(
      {
        storeProductId: product.id,
        productId: product.productId,
        name: product.name,
        image: storeProductCover(product),
        category: product.category,
        variantId: variant?.id ?? '',
        variantLabel,
        unitPrice: variant?.price ?? product.retailPrice,
        stock: variant?.stock ?? product.stock,
        supplierType: product.supplier?.type ?? 'platform',
        supplierId: product.supplier?.id ?? null,
        supplierName: product.supplier?.name ?? '',
        fulfilmentMode: product.fulfilmentMode ?? 'store',
      },
      {
        slug: store.slug,
        name: store.name,
        deliveryFee: store.deliveryFee,
        freeDeliveryThreshold: store.freeDeliveryThreshold,
        pickupEnabled: store.pickupEnabled,
        pickupAddress: store.pickupAddress,
        deliveryEstimate: store.deliveryEstimate,
        deliveryZones: store.deliveryZones,
        paused: store.paused,
        pauseNote: store.pauseNote,
      },
    );

    if (result.added) {
      this.analytics.track('add_to_cart', { slug: store.slug, productId: product.id });
      this.differentStore.set(null);
      this.addMessage.set(`${product.name}${variant ? ` (${variantLabel})` : ''} added to your cart.`);
      if (goToCheckout) this.router.navigate(['/checkout']);
      return;
    }
    if (result.reason === 'paused') {
      this.addMessage.set(store.pauseNote || 'This store is temporarily paused. Please try again later.');
      return;
    }
    if (result.reason === 'different-store') {
      this.differentStore.set(result.currentStore || 'another store');
      this.addMessage.set(
        `Your cart is from ${result.currentStore || 'another store'}. Clear it to add this product.`,
      );
      return;
    }
    if (result.reason === 'limit') {
      this.addMessage.set(`Only ${result.quantity ?? this.displayStock()} available in this store.`);
      return;
    }
    this.addMessage.set('This product is currently out of stock.');
  }

  protected clearAndAdd(): void {
    this.cart.clear();
    this.differentStore.set(null);
    this.addToCart(true);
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

  protected whatsappLink(): string {
    const store = this.store();
    const product = this.product();
    if (!store || !product) return '';
    const raw = String(store.whatsapp || store.phone || '').replace(/[^\d]/g, '');
    if (!raw) return '';
    const number = raw.startsWith('0') ? `234${raw.slice(1)}` : raw;
    const message = encodeURIComponent(
      `Hello ${store.name}, I'm interested in ${product.name} (${product.retailPrice ? `₦${product.retailPrice.toLocaleString()}` : 'your store'}) on MarketSpase Store.`,
    );
    return `https://wa.me/${number}?text=${message}`;
  }

  protected trackWhatsapp(): void {
    const store = this.store();
    const product = this.product();
    if (store && product) this.analytics.track('whatsapp_click', { slug: store.slug, productId: product.id });
  }

  protected share(): void {
    const store = this.store();
    const product = this.product();
    if (!store || !product || this.sharing()) return;
    this.sharing.set(true);
    this.shareMessage.set(null);
    this.storesApi.getProductShare(store.slug, product.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: async (response) => {
          const result = await this.productShare.share(response.data);
          this.sharing.set(false);
          if (result === 'cancelled') return;
          this.analytics.track('share_click', { slug: store.slug, productId: product.id });
          this.shareMessage.set(
            result === 'copied'
              ? 'Caption and product link copied. Paste it into your WhatsApp status.'
              : result === 'shared'
                ? 'Share sheet opened. Choose WhatsApp, Instagram or another app.'
                : 'Could not open sharing. Try copying the product link instead.',
          );
        },
        error: () => {
          this.sharing.set(false);
          this.shareMessage.set('Could not prepare this share. Please try again.');
        },
      });
  }

  private load(slug: string, productId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.storesApi.getProduct(slug, productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.detail.set(response.data);
          this.loading.set(false);
          const product = response.data.product;
          const store = response.data.store;
          if (store.slug && store.slug !== slug) {
            this.router.navigate(['/', store.slug, 'product', product.id], { replaceUrl: true });
            return;
          }
          this.seo.setPage({
            title: `${product.name} | ${store.name} | MarketSpase Store`,
            description: product.shortDesc || `Buy ${product.name} from ${store.name} on MarketSpase Store.`,
            path: `/${store.slug}/product/${product.id}`,
            image: storeProductCover(product) || undefined,
          });
          this.analytics.track('product_view', { slug: store.slug, productId: product.id });
          this.loadReviews(store.slug, product.id);
          this.loadQuestions(store.slug, product.id);
          this.loadRelated(store.slug, product.id);
        },
        error: (err: unknown) => {
          this.error.set(storeError(err));
          this.loading.set(false);
        },
      });
  }

  private loadReviews(slug: string, productId: string): void {
    this.storesApi.getProductReviews(slug, productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.reviews.set(response.data),
        error: () => { /* reviews are optional */ },
      });
  }

  private loadQuestions(slug: string, productId: string): void {
    this.storesApi.getProductQuestions(slug, productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.questions.set(response.data ?? []),
        error: () => { /* questions are optional */ },
      });
  }

  protected askQuestion(event?: Event): void {
    event?.preventDefault();
    const store = this.store();
    const product = this.product();
    if (!store || !product || this.questionBusy()) return;
    const customerName = this.questionName().trim();
    const customerEmail = this.questionEmail().trim();
    const question = this.questionText().trim();
    this.questionMessage.set(null);
    this.questionError.set(null);
    if (customerName.length < 2) {
      this.questionError.set('Add your name so the store knows who is asking.');
      return;
    }
    if (question.length < 5) {
      this.questionError.set('Write a question of at least 5 characters.');
      return;
    }
    if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      this.questionError.set('Check your email address or leave it blank.');
      return;
    }
    this.questionBusy.set(true);
    this.storesApi.askProductQuestion(store.slug, product.id, {
      customerName,
      customerEmail,
      question,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.questionBusy.set(false);
        this.questionText.set('');
        this.questionMessage.set('Question sent. The store will answer it here once published.');
      },
      error: (err: unknown) => {
        this.questionBusy.set(false);
        this.questionError.set(storeError(err));
      },
    });
  }

  private loadRelated(slug: string, productId: string): void {
    this.storesApi.getStore(slug)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.related.set(
          (response.data.products ?? [])
            .filter((item) => item.id !== productId && item.stock > 0)
            .slice(0, 4),
        ),
        error: () => { /* related products are optional */ },
      });
  }

  protected image(product: StoreProductPublic): string {
    return storeProductCover(product);
  }

  protected stars(rating: number): number[] {
    return [1, 2, 3, 4, 5].map((step) => (rating >= step - 0.25 ? 1 : 0));
  }

  protected reviewDate(value: string | null): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  protected discountPercent(): number {
    const price = this.displayPrice();
    const compareAt = this.displayCompareAt();
    if (!compareAt || compareAt <= price) return 0;
    return Math.round(((compareAt - price) / compareAt) * 100);
  }
}
