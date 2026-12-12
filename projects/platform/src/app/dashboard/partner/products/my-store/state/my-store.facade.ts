import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { finalize, switchMap } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { StoreService } from '../../../../../core/store/store.service';
import {
  publicLeadPageUrl,
  publicStorefrontUrl,
  publicStoreProductShareUrl,
} from '../../../../../core/store/public-links';
import { StoreCounts, StoreProduct, StoreProfile, StoreReceipt } from '../../../../../core/store/store.models';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';

type Tab = 'overview' | 'listings' | 'receipts' | 'settings';
type StoreForm = {
  name: string;
  tagline: string;
  bio: string;
  logo: string;
  banner: string;
  whatsapp: string;
  phone: string;
  instagram: string;
  tiktok: string;
  facebook: string;
  x: string;
  youtube: string;
  deliveryNote: string;
  deliveryFee: number;
  returnPolicy: string;
  autoPublish: boolean;
};

const EMPTY_FORM: StoreForm = {
  name: '', tagline: '', bio: '', logo: '', banner: '', whatsapp: '', phone: '',
  instagram: '', tiktok: '', facebook: '', x: '', youtube: '', deliveryNote: '',
  deliveryFee: 0, returnPolicy: '', autoPublish: false,
};

/** Shared partner store cockpit state, listings and settings. */
@Injectable()
export class MyStoreFacade {
  private readonly storeApi = inject(StoreService);
  private readonly auth = inject(AuthService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly uploadingKind = signal<'logo' | 'banner' | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly store = signal<StoreProfile | null>(null);
  readonly counts = signal<StoreCounts>({ published: 0, draft: 0, paused: 0, pendingReceipts: 0 });
  readonly products = signal<StoreProduct[]>([]);
  readonly receipts = signal<StoreReceipt[]>([]);
  readonly form = signal<StoreForm>({ ...EMPTY_FORM });
  readonly priceDrafts = signal<Record<string, string>>({});
  readonly stockDrafts = signal<Record<string, string>>({});
  readonly tab = signal<Tab>('overview');

  readonly isPartner = computed(() => {
    const user = this.auth.currentUser();
    return !!user && user.capabilities?.suspended !== true;
  });
  readonly kycReady = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return false;
    if (user.capabilities?.kycVerified === true) return true;
    return (user.kycStatus ?? 'not_started') === 'verified';
  });
  readonly storeUrl = computed(() => {
    const slug = this.store()?.slug ?? this.auth.currentUser()?.username ?? '';
    return slug ? publicStorefrontUrl(slug) : '';
  });
  readonly leadPageUrl = computed(() => {
    const username = String(this.auth.currentUser()?.username ?? '').trim();
    return username ? publicLeadPageUrl(username) : '';
  });
  readonly readinessChecks = computed(() => {
    const f = this.form();
    return [
      { key: 'name', label: 'Store name', done: Boolean(f.name.trim()) },
      { key: 'tagline', label: 'Tagline', done: Boolean(f.tagline.trim()) },
      { key: 'bio', label: 'Store story', done: Boolean(f.bio.trim()) },
      { key: 'whatsapp', label: 'WhatsApp contact', done: Boolean(f.whatsapp.trim()) },
      { key: 'delivery', label: 'Delivery note', done: Boolean(f.deliveryNote.trim()) },
      { key: 'returns', label: 'Return policy', done: Boolean(f.returnPolicy.trim()) },
      { key: 'listing', label: 'At least one published listing', done: this.counts().published > 0 },
    ];
  });

  readonly readiness = computed(() => {
    const checks = this.readinessChecks();
    const done = checks.filter((check) => check.done).length;
    return { done, total: checks.length, percent: Math.round((done / checks.length) * 100) };
  });

  private started = false;

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    if (!this.isPartner() || !this.kycReady()) {
      this.loading.set(false);
      return;
    }
    this.load();
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.getElementById('store-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  reload(): void { this.load(); }
  setForm(field: keyof StoreForm, value: unknown): void { this.form.update((form) => ({ ...form, [field]: value })); }
  setPrice(id: string, value: unknown): void { this.priceDrafts.update((drafts) => ({ ...drafts, [id]: String(value ?? '') })); }
  priceFor(product: StoreProduct): string { return this.priceDrafts()[product.id] ?? String(product.retailPrice ?? ''); }
  setStock(id: string, value: unknown): void { this.stockDrafts.update((drafts) => ({ ...drafts, [id]: String(value ?? '') })); }
  stockFor(product: StoreProduct): string { return this.stockDrafts()[product.id] ?? String(product.stock ?? ''); }

  imageUrl(image: string): string {
    const value = String(image ?? '').trim();
    if (!value) return '';
    if (/^(https?:)?\/\//i.test(value) || value.startsWith('/')) return value;
    if (value.startsWith('assets/')) return `/${value}`;
    if (/\.(png|jpe?g|webp|gif|avif)$/i.test(value)) return `/img/products/${value}`;
    return `/img/products/${value}.PNG`;
  }

  copyStoreLink(): void {
    const url = this.storeUrl();
    if (!url) return;
    const done = () => this.ui.success('Store link copied');
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, done);
    else done();
  }

  copyLeadPageLink(): void {
    const url = this.leadPageUrl();
    if (!url) return;
    const done = () => this.ui.success('Personal lead page link copied');
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, done);
    else done();
  }

  saveSettings(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.storeApi.updateStore({ ...this.form() }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (response) => { this.applyStore(response.data); this.ui.success('Store settings saved'); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  publishStore(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.storeApi.updateStore({ ...this.form(), status: 'published' }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (response) => { this.applyStore(response.data); this.ui.success('Store is live'); this.load(); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  uploadImage(event: Event, kind: 'logo' | 'banner'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file || this.uploadingKind()) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      this.ui.info('Choose a JPG, PNG, WebP or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.ui.info('Image must be 5MB or smaller.');
      return;
    }
    this.uploadingKind.set(kind);
    this.error.set(null);
    this.storeApi.uploadImage(file, kind).pipe(
      switchMap((response) => {
        const url = response.data.url;
        this.setForm(kind, url);
        this.store.update((current) => current ? { ...current, [kind]: url } : current);
        return this.storeApi.updateStore({ [kind]: url });
      }),
      finalize(() => this.uploadingKind.set(null)),
    ).subscribe({
      next: (response) => {
        this.setForm(kind, response.data[kind] ?? '');
        this.store.set(response.data);
        this.ui.success(`${kind === 'logo' ? 'Logo' : 'Banner'} uploaded and saved`);
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  removeImage(kind: 'logo' | 'banner'): void {
    if (this.uploadingKind()) return;
    const previous = this.form()[kind];
    this.uploadingKind.set(kind);
    this.error.set(null);
    this.setForm(kind, '');
    this.store.update((current) => current ? { ...current, [kind]: '' } : current);
    this.storeApi.updateStore({ [kind]: '' }).pipe(finalize(() => this.uploadingKind.set(null))).subscribe({
      next: (response) => {
        this.setForm(kind, response.data[kind] ?? '');
        this.store.set(response.data);
        this.ui.success(`${kind === 'logo' ? 'Logo' : 'Banner'} removed`);
      },
      error: (err: ApiError) => {
        this.setForm(kind, previous);
        this.store.update((current) => current ? { ...current, [kind]: previous } : current);
        this.error.set(userError(err));
      },
    });
  }

  setStoreStatus(status: 'draft' | 'published'): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.storeApi.updateStore({ ...this.form(), status }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (response) => {
        this.applyStore(response.data);
        this.ui.success(status === 'published' ? 'Store is live' : 'Store hidden from the directory');
        this.load();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  saveListing(product: StoreProduct): void {
    const price = Number(this.priceFor(product));
    if (!Number.isFinite(price) || price <= 0) { this.ui.info('Enter a retail price above zero.'); return; }
    this.busyId.set(product.id);
    this.error.set(null);
    this.storeApi.updateProduct(product.id, { retailPrice: price }).pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => { this.ui.success('Retail price updated'); this.loadProducts(); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  saveStock(product: StoreProduct): void {
    if (product.supplier?.type !== 'partner') {
      this.ui.info('MarketSpase-owned stock is updated through stock receipts.');
      return;
    }
    const stock = Math.max(Math.floor(Number(this.stockFor(product)) || 0), 0);
    this.busyId.set(product.id);
    this.error.set(null);
    this.storeApi.updateProduct(product.id, { stock }).pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => { this.ui.success('Listing stock updated'); this.loadProducts(); this.loadStore(); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  deleteListing(product: StoreProduct): void {
    if (product.supplier?.type !== 'partner') {
      this.ui.info('MarketSpase-owned listings can be paused but not deleted.');
      return;
    }
    const confirmed = typeof window === 'undefined'
      ? true
      : window.confirm(`Remove "${product.name}" from your store? This cannot be undone.`);
    if (!confirmed) return;
    this.busyId.set(product.id);
    this.error.set(null);
    this.storeApi.deleteProduct(product.id).pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => { this.ui.success('Listing removed'); this.loadProducts(); this.loadStore(); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  toggleListing(product: StoreProduct): void {
    const nextStatus = product.status === 'published' ? 'paused' : 'published';
    this.busyId.set(product.id);
    this.error.set(null);
    this.storeApi.updateProduct(product.id, { status: nextStatus }).pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.ui.success(
          nextStatus === 'published'
            ? 'Listing published — share it with your network'
            : 'Listing paused',
        );
        this.loadProducts();
        this.loadStore();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  async shareListing(product: StoreProduct): Promise<void> {
    if (product.status !== 'published') {
      this.ui.info('Publish this listing before sharing it with customers.');
      return;
    }
    const slug = String(this.store()?.slug ?? this.auth.currentUser()?.username ?? '').trim();
    if (!slug) {
      this.ui.info('Finish your store setup before sharing this product.');
      return;
    }
    const url = publicStoreProductShareUrl(slug, product.id);
    const price = Number(product.retailPrice ?? 0).toLocaleString('en-NG');
    const text = `${product.name} \u2014 \u20a6${price}\nShop from my store: ${url}`;
    const nav = typeof navigator === 'undefined' ? null : navigator;
    if (nav?.share) {
      try {
        await nav.share({ title: product.name, text });
        return;
      } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') return;
      }
    }
    try {
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        this.ui.success('Product caption and link copied');
        return;
      }
    } catch {
      /* fall through */
    }
    this.ui.info('Could not open sharing. Open your storefront and share from the product page.');
  }

  confirmReceipt(receipt: StoreReceipt): void {
    this.busyId.set(receipt.id);
    this.error.set(null);
    this.storeApi.confirmReceipt(receipt.id).pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: (response) => { this.ui.success(`${response.data.credited} units added to your store`); this.load(); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  statusLabel(status: string): string {
    if (status === 'published') return 'Live';
    if (status === 'paused') return 'Paused';
    return 'Draft';
  }

  receiptUnits(receipt: StoreReceipt): number {
    return (receipt.items ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.storeApi.myStore().pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (response) => {
        this.applyStore(response.data.store);
        this.counts.set(response.data.counts);
        this.loadProducts();
        this.loadReceipts();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private loadStore(): void {
    this.storeApi.myStore().subscribe({
      next: (response) => { this.applyStore(response.data.store); this.counts.set(response.data.counts); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private loadProducts(): void {
    this.storeApi.myProducts().subscribe({
      next: (response) => {
        this.products.set(response.data ?? []);
        const drafts: Record<string, string> = {};
        const stocks: Record<string, string> = {};
        for (const product of response.data ?? []) {
          drafts[product.id] = String(product.retailPrice ?? '');
          stocks[product.id] = String(product.stock ?? '');
        }
        this.priceDrafts.set(drafts);
        this.stockDrafts.set(stocks);
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private loadReceipts(): void {
    this.storeApi.receipts().subscribe({
      next: (response) => this.receipts.set(response.data ?? []),
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private applyStore(store: StoreProfile): void {
    this.store.set(store);
    this.form.set({
      name: store.name ?? '', tagline: store.tagline ?? '', bio: store.bio ?? '',
      logo: store.logo ?? '', banner: store.banner ?? '', whatsapp: store.whatsapp ?? '',
      phone: store.phone ?? '', instagram: store.instagram ?? '', tiktok: store.tiktok ?? '',
      facebook: store.facebook ?? '', x: store.x ?? '', youtube: store.youtube ?? '',
      deliveryNote: store.deliveryNote ?? '', deliveryFee: Number(store.deliveryFee) || 0,
      returnPolicy: store.returnPolicy ?? '', autoPublish: store.autoPublish === true,
    });
  }
}
