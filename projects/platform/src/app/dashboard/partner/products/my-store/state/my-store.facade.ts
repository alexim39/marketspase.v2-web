import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { finalize, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { StoreService } from '../../../../../core/store/store.service';
import {
  publicLeadPageUrl,
  publicStorefrontUrl,
  publicStoreProductShareUrl,
} from '../../../../../core/store/public-links';
import { StoreCounts, StoreProduct, StoreProfile, StoreReceipt } from '../../../../../core/store/store.models';
import { StoreAnalytics, StoreQuestion, StoreReview } from '../../../../../core/store/store.models';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';

type Tab = 'overview' | 'listings' | 'receipts' | 'feedback' | 'settings';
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
  freeDeliveryThreshold: number;
  pickupEnabled: boolean;
  pickupAddress: string;
  deliveryEstimate: string;
  deliveryZones: Array<{ states: string; fee: number }>;
  returnPolicy: string;
  paused: boolean;
  pauseNote: string;
  recoveryEnabled: boolean;
  recoveryDelayHours: number;
  reviewRequestEnabled: boolean;
  reviewRequestDelayDays: number;
  lowStockAlertsEnabled: boolean;
  autoPublish: boolean;
};

const EMPTY_FORM: StoreForm = {
  name: '', tagline: '', bio: '', logo: '', banner: '', whatsapp: '', phone: '',
  instagram: '', tiktok: '', facebook: '', x: '', youtube: '', deliveryNote: '',
  deliveryFee: 0, freeDeliveryThreshold: 0, pickupEnabled: false, pickupAddress: '',
  deliveryEstimate: '', deliveryZones: [], returnPolicy: '', paused: false, pauseNote: '',
  recoveryEnabled: true, recoveryDelayHours: 2,
  reviewRequestEnabled: true, reviewRequestDelayDays: 3,
  lowStockAlertsEnabled: true, autoPublish: false,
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
  readonly analytics = signal<StoreAnalytics | null>(null);
  readonly reviews = signal<StoreReview[]>([]);
  readonly questions = signal<StoreQuestion[]>([]);
  readonly replyDrafts = signal<Record<string, string>>({});
  readonly replyBusyId = signal<string | null>(null);
  readonly questionDrafts = signal<Record<string, string>>({});
  readonly questionBusyId = signal<string | null>(null);
  readonly bulkBusy = signal(false);
  readonly form = signal<StoreForm>({ ...EMPTY_FORM });
  readonly priceDrafts = signal<Record<string, string>>({});
  readonly compareAtDrafts = signal<Record<string, string>>({});
  readonly stockDrafts = signal<Record<string, string>>({});
  readonly lowStockDrafts = signal<Record<string, string>>({});
  readonly tab = signal<Tab>('overview');

  readonly pendingQuestionCount = computed(
    () => this.questions().filter((question) => question.status === 'pending').length,
  );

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
  addDeliveryZone(): void {
    this.form.update((form) => ({
      ...form,
      deliveryZones: [...(form.deliveryZones ?? []), { states: '', fee: 0 }],
    }));
  }
  removeDeliveryZone(index: number): void {
    this.form.update((form) => ({
      ...form,
      deliveryZones: (form.deliveryZones ?? []).filter((_, i) => i !== index),
    }));
  }
  setDeliveryZone(index: number, field: 'states' | 'fee', value: unknown): void {
    this.form.update((form) => ({
      ...form,
      deliveryZones: (form.deliveryZones ?? []).map((zone, i) => (
        i === index ? { ...zone, [field]: field === 'fee' ? Number(value) || 0 : String(value ?? '') } : zone
      )),
    }));
  }
  setPrice(id: string, value: unknown): void { this.priceDrafts.update((drafts) => ({ ...drafts, [id]: String(value ?? '') })); }
  priceFor(product: StoreProduct): string { return this.priceDrafts()[product.id] ?? String(product.retailPrice ?? ''); }
  setCompareAt(id: string, value: unknown): void { this.compareAtDrafts.update((drafts) => ({ ...drafts, [id]: String(value ?? '') })); }
  compareAtFor(product: StoreProduct): string { return this.compareAtDrafts()[product.id] ?? String(product.compareAtPrice ?? ''); }
  setStock(id: string, value: unknown): void { this.stockDrafts.update((drafts) => ({ ...drafts, [id]: String(value ?? '') })); }
  stockFor(product: StoreProduct): string { return this.stockDrafts()[product.id] ?? String(product.stock ?? ''); }
  setLowStock(id: string, value: unknown): void { this.lowStockDrafts.update((drafts) => ({ ...drafts, [id]: String(value ?? '') })); }
  lowStockFor(product: StoreProduct): string { return this.lowStockDrafts()[product.id] ?? String(product.lowStockThreshold ?? 5); }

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
    this.storeApi.updateStore(this.settingsPayload()).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (response) => { this.applyStore(response.data); this.ui.success('Store settings saved'); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private settingsPayload(): Record<string, unknown> {
    const form = this.form();
    return {
      ...form,
      deliveryZones: (form.deliveryZones ?? [])
        .map((zone) => ({
          states: String(zone.states ?? '')
            .split(',')
            .map((state) => state.trim())
            .filter(Boolean),
          fee: Number(zone.fee) || 0,
        }))
        .filter((zone) => zone.states.length > 0),
    };
  }

  downloadStatement(from: string, to: string): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.storeApi.statement(from, to).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: (blob) => {
        if (typeof document === 'undefined') return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `marketspase-statement-${from}-${to}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        this.ui.success('Statement downloaded');
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  exportProductsCsv(): void {
    if (this.bulkBusy()) return;
    this.bulkBusy.set(true);
    this.error.set(null);
    this.storeApi.exportProducts().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.bulkBusy.set(false)),
    ).subscribe({
      next: (blob) => {
        if (typeof document === 'undefined') return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `marketspase-products-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        this.ui.success('Product CSV downloaded');
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  importProductsCsv(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file || this.bulkBusy()) return;
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      this.ui.info('Choose a CSV file exported from this page.');
      return;
    }
    if (file.size > 1024 * 1024) {
      this.ui.info('CSV files must be 1 MB or smaller.');
      return;
    }
    this.bulkBusy.set(true);
    this.error.set(null);
    this.storeApi.importProducts(file).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.bulkBusy.set(false)),
    ).subscribe({
      next: (response) => {
        const result = response.data;
        this.loadProducts();
        if (result.errors.length > 0) {
          this.ui.info(`${result.updated} updated. ${result.errors.length} row(s) need attention. First: ${result.errors[0].message}`);
        } else {
          this.ui.success(`${result.updated} listing${result.updated === 1 ? '' : 's'} updated`);
        }
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  publishStore(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.storeApi.updateStore({ ...this.settingsPayload(), status: 'published' }).pipe(finalize(() => this.saving.set(false))).subscribe({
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
    this.storeApi.updateStore({ ...this.settingsPayload(), status }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (response) => {
        this.applyStore(response.data);
        this.ui.success(status === 'published' ? 'Store is live' : 'Store hidden from the directory');
        this.load();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  saveListing(product: StoreProduct): void {
    if (product.variants?.length) {
      this.ui.info('Edit the option values to change price or stock.');
      return;
    }
    const price = Number(this.priceFor(product));
    if (!Number.isFinite(price) || price <= 0) { this.ui.info('Enter a retail price above zero.'); return; }
    const compareAt = Number(this.compareAtFor(product)) || 0;
    if (compareAt > 0 && compareAt <= price) {
      this.ui.info('Compare-at price must be higher than the selling price.');
      return;
    }
    this.busyId.set(product.id);
    this.error.set(null);
    this.storeApi.updateProduct(product.id, {
      retailPrice: price,
      compareAtPrice: compareAt,
    }).pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => { this.ui.success('Pricing updated'); this.loadProducts(); },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  saveStock(product: StoreProduct): void {
    if (product.variants?.length) {
      this.ui.info('Edit the option values to change stock.');
      return;
    }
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

  saveLowStock(product: StoreProduct): void {
    const threshold = Math.max(Math.floor(Number(this.lowStockFor(product)) || 0), 0);
    this.busyId.set(product.id);
    this.error.set(null);
    this.storeApi.updateProduct(product.id, { lowStockThreshold: threshold })
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: () => { this.ui.success('Low-stock alert updated'); this.loadProducts(); },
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
        this.loadAnalytics();
        this.loadReviews();
        this.loadQuestions();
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
        const compareDrafts: Record<string, string> = {};
        const stocks: Record<string, string> = {};
        const lowStocks: Record<string, string> = {};
        for (const product of response.data ?? []) {
          drafts[product.id] = String(product.retailPrice ?? '');
          compareDrafts[product.id] = String(product.compareAtPrice ?? '');
          stocks[product.id] = String(product.stock ?? '');
          lowStocks[product.id] = String(product.lowStockThreshold ?? 5);
        }
        this.priceDrafts.set(drafts);
        this.compareAtDrafts.set(compareDrafts);
        this.stockDrafts.set(stocks);
        this.lowStockDrafts.set(lowStocks);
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

  private loadAnalytics(): void {
    this.storeApi.analytics(30).subscribe({
      next: (response) => this.analytics.set(response.data),
      error: () => { /* analytics is supplemental */ },
    });
  }

  private loadReviews(): void {
    this.storeApi.reviews().subscribe({
      next: (response) => this.reviews.set(response.data ?? []),
      error: () => { /* reviews are supplemental */ },
    });
  }

  private loadQuestions(): void {
    this.storeApi.questions().subscribe({
      next: (response) => this.questions.set(response.data ?? []),
      error: () => { /* questions are supplemental */ },
    });
  }

  setReplyDraft(reviewId: string, value: unknown): void {
    this.replyDrafts.update((drafts) => ({ ...drafts, [reviewId]: String(value ?? '') }));
  }

  replyFor(review: StoreReview): string {
    return this.replyDrafts()[review.id] ?? review.partnerReply?.body ?? '';
  }

  saveReply(review: StoreReview): void {
    if (this.replyBusyId()) return;
    const body = this.replyFor(review).trim();
    this.replyBusyId.set(review.id);
    this.error.set(null);
    this.storeApi.replyToReview(review.id, body).pipe(
      finalize(() => this.replyBusyId.set(null)),
    ).subscribe({
      next: (response) => {
        this.reviews.update((rows) => rows.map((row) => (row.id === review.id ? response.data : row)));
        this.replyDrafts.update((drafts) => ({ ...drafts, [review.id]: response.data.partnerReply?.body ?? '' }));
        this.ui.success(body ? 'Reply published' : 'Reply removed');
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  setQuestionDraft(questionId: string, value: unknown): void {
    this.questionDrafts.update((drafts) => ({ ...drafts, [questionId]: String(value ?? '') }));
  }

  questionDraftFor(question: StoreQuestion): string {
    return this.questionDrafts()[question.id] ?? question.answer ?? '';
  }

  saveQuestionAnswer(question: StoreQuestion): void {
    if (this.questionBusyId()) return;
    const answer = this.questionDraftFor(question).trim();
    if (!answer) {
      this.ui.info('Write an answer before publishing.');
      return;
    }
    this.questionBusyId.set(question.id);
    this.error.set(null);
    this.storeApi.updateQuestion(question.id, { answer }).pipe(
      finalize(() => this.questionBusyId.set(null)),
    ).subscribe({
      next: (response) => {
        this.replaceQuestion(response.data);
        this.questionDrafts.update((drafts) => ({ ...drafts, [question.id]: response.data.answer ?? '' }));
        this.ui.success('Answer published');
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  setQuestionStatus(question: StoreQuestion, status: 'pending' | 'hidden'): void {
    if (this.questionBusyId()) return;
    this.questionBusyId.set(question.id);
    this.error.set(null);
    this.storeApi.updateQuestion(question.id, { status }).pipe(
      finalize(() => this.questionBusyId.set(null)),
    ).subscribe({
      next: (response) => {
        this.replaceQuestion(response.data);
        this.questionDrafts.update((drafts) => ({ ...drafts, [question.id]: response.data.answer ?? '' }));
        this.ui.success(status === 'hidden' ? 'Question hidden' : 'Question restored');
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private replaceQuestion(question: StoreQuestion): void {
    this.questions.update((rows) => rows.map((row) => (row.id === question.id ? question : row)));
  }

  private applyStore(store: StoreProfile): void {
    this.store.set(store);
    this.form.set({
      name: store.name ?? '', tagline: store.tagline ?? '', bio: store.bio ?? '',
      logo: store.logo ?? '', banner: store.banner ?? '', whatsapp: store.whatsapp ?? '',
      phone: store.phone ?? '', instagram: store.instagram ?? '', tiktok: store.tiktok ?? '',
      facebook: store.facebook ?? '', x: store.x ?? '', youtube: store.youtube ?? '',
      deliveryNote: store.deliveryNote ?? '', deliveryFee: Number(store.deliveryFee) || 0,
      freeDeliveryThreshold: Number(store.freeDeliveryThreshold) || 0,
      pickupEnabled: store.pickupEnabled === true,
      pickupAddress: store.pickupAddress ?? '',
      deliveryEstimate: store.deliveryEstimate ?? '',
      deliveryZones: (store.deliveryZones ?? []).map((zone) => ({
        states: (zone.states ?? []).join(', '),
        fee: Number(zone.fee) || 0,
      })),
      returnPolicy: store.returnPolicy ?? '',
      paused: store.paused === true,
      pauseNote: store.pauseNote ?? '',
      recoveryEnabled: store.recoveryEnabled !== false,
      recoveryDelayHours: Number(store.recoveryDelayHours) || 2,
      reviewRequestEnabled: store.reviewRequestEnabled !== false,
      reviewRequestDelayDays: Number(store.reviewRequestDelayDays) || 3,
      lowStockAlertsEnabled: store.lowStockAlertsEnabled !== false,
      autoPublish: store.autoPublish === true,
    });
  }
}
