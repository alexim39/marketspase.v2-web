import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { StoreService } from '../../../../core/store/store.service';
import { UiFeedbackService } from '../../../../core/ui/ui-feedback.service';
import { ApiError, userError } from '../../../../core/http/api-error';
import { PartnerProductPayload, ProductInterface, ProductService } from '../monthly-purchase.service';

type SellTab = 'products' | 'new' | 'orders';

type ProductForm = {
  name: string;
  sku: string;
  category: string;
  shortDesc: string;
  desc: string;
  benefits: string;
  howToUse: string;
  deliveryNote: string;
  stock: number | null;
  supplierNetPrice: number | null;
  retailPrice: number | null;
  state: string;
  city: string;
  area: string;
  deliveryStates: string;
};

const EMPTY_FORM: ProductForm = {
  name: '',
  sku: '',
  category: 'Essentials',
  shortDesc: '',
  desc: '',
  benefits: '',
  howToUse: '',
  deliveryNote: '',
  stock: 0,
  supplierNetPrice: null,
  retailPrice: null,
  state: '',
  city: '',
  area: '',
  deliveryStates: '',
};

const money = (value: number | null | undefined) => Number(value) || 0;

/**
 * Supplier desk: a partner uploads a product, submits it for approval, and
 * fulfils the orders that come from their approved listings.
 */
@Component({
  selector: 'async-sell-product',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ProductService],
  imports: [
    CurrencyPipe,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './sell.component.html',
  styleUrls: ['./sell.component.scss'],
})
export class SellProductComponent implements OnInit {
  private readonly productsApi = inject(ProductService);
  private readonly storesApi = inject(StoreService);
  private readonly auth = inject(AuthService);
  private readonly ui = inject(UiFeedbackService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly tab = signal<SellTab>('products');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly products = signal<ProductInterface[]>([]);
  protected readonly summary = signal({
    products: 0,
    active: 0,
    pendingApproval: 0,
    totalStock: 0,
    unitsSold: 0,
    grossSales: 0,
    supplierEarnings: 0,
    escrowHeld: 0,
  });
  protected readonly stockDrafts = signal<Record<string, string>>({});
  protected readonly orders = signal<Array<Record<string, unknown>>>([]);
  protected readonly ordersLoading = signal(false);
  protected readonly payouts = signal<Array<Record<string, unknown>>>([]);
  protected readonly payoutsLoading = signal(false);
  protected readonly storeOrders = signal<Array<Record<string, any>>>([]);
  protected readonly storeOrdersLoading = signal(false);
  protected readonly activeStoreOrder = signal<Record<string, any> | null>(null);
  protected readonly storeCourier = signal('');
  protected readonly storeTracking = signal('');
  protected readonly storeTrackingUrl = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly form = signal<ProductForm>({ ...EMPTY_FORM });
  protected readonly media = signal<Array<Record<string, any>>>([]);
  protected readonly activeOrder = signal<Record<string, unknown> | null>(null);
  protected readonly courier = signal('');
  protected readonly trackingNumber = signal('');
  protected readonly trackingUrl = signal('');
  private started = false;

  protected readonly categories = [
    'Apparel',
    'Beauty & Personal Care',
    'Books & Stationery',
    'Digital Products',
    'Electronics',
    'Essentials',
    'Fashion Accessories',
    'Food & Beverage',
    'Health & Wellness',
    'Home & Living',
    'Baby & Kids',
    'Services',
    'Sports & Fitness',
    'Other',
  ];

  protected readonly partner = computed(() => this.auth.currentUser());
  protected readonly canSell = computed(() => {
    const user = this.partner();
    const caps = user?.capabilities;
    if (!user || caps?.suspended) return false;
    if (caps?.canSupplyProducts === true) return true;
    return (user.kycStatus ?? 'verified') === 'verified' || caps?.kycVerified === true;
  });

  protected readonly pendingCount = computed(() => (
    this.products().filter((product) => product.approvalStatus === 'pending').length
  ));

  protected readonly approvedCount = computed(() => (
    this.products().filter((product) => product.approvalStatus === 'approved').length
  ));

  protected readonly pageTitle = computed(() => {
    if (this.tab() === 'new') return this.editingId() ? 'Edit product' : 'List a new product';
    if (this.tab() === 'orders') return 'Supplier orders';
    return 'Manage supplied products';
  });

  protected readonly pageMeta = computed(() => {
    if (this.tab() === 'new') {
      return 'Upload a product, set your price and the price partners should sell at. Admin reviews it before it goes live.';
    }
    if (this.tab() === 'orders') {
      return 'Fulfil product orders and customer store orders. Add courier and tracking details, then mark shipped or delivered.';
    }
    return 'Track stock, units sold, sales value and money still held in escrow for every product you uploaded.';
  });

  /** `/sell` is the create entry point; `/manage` is the inventory entry point. */
  private get entryMode(): 'sell' | 'manage' {
    return this.route.snapshot.data['supplierTab'] === 'new' ? 'sell' : 'manage';
  }

  ngOnInit(): void {
    if (this.started) return;
    this.started = true;
    const entryTab = this.route.snapshot.data['supplierTab'];
    if (entryTab === 'new' || entryTab === 'orders' || entryTab === 'products') {
      this.tab.set(entryTab);
    }
    if (!this.form().sku) {
      this.form.update((form) => ({ ...form, sku: this.generateSku(form.category) }));
    }
    if (!this.canSell()) {
      this.loading.set(false);
      return;
    }
    this.loadProducts();
  }

  private generateSku(category = 'Essentials'): string {
    const categoryCode = String(category || 'PRD')
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 3)
      .toUpperCase() || 'PRD';
    const stamp = Date.now().toString(36).toUpperCase().slice(-6);
    const random = Math.random().toString(36).slice(2, 5).toUpperCase();
    return `MS-${categoryCode}-${stamp}${random}`;
  }

  protected regenerateSku(): void {
    this.form.update((form) => ({ ...form, sku: this.generateSku(form.category) }));
  }

  protected setTab(tab: SellTab): void {
    this.tab.set(tab);
    if (tab === 'orders') this.loadOrders();
  }

  protected loadProducts(): void {
    this.loading.set(true);
    this.error.set(null);
    this.productsApi.getPartnerProductManagement().subscribe({
      next: (response) => {
        this.products.set(response.data?.products ?? []);
        this.summary.set(response.data?.summary ?? {
          products: 0,
          active: 0,
          pendingApproval: 0,
          totalStock: 0,
          unitsSold: 0,
          grossSales: 0,
          supplierEarnings: 0,
          escrowHeld: 0,
        });
        this.stockDrafts.set({});
        this.loading.set(false);
      },
      error: (err: ApiError) => {
        this.error.set(userError(err));
        this.loading.set(false);
      },
    });
  }

  protected loadOrders(): void {
    this.ordersLoading.set(true);
    this.productsApi.supplierOrders('Pending').subscribe({
      next: (response) => {
        this.orders.set(response.data ?? []);
        this.ordersLoading.set(false);
      },
      error: (err: ApiError) => {
        this.error.set(userError(err));
        this.ordersLoading.set(false);
      },
    });
    this.payoutsLoading.set(true);
    this.productsApi.supplierOrders('Fulfilled').subscribe({
      next: (response) => {
        this.payouts.set(response.data ?? []);
        this.payoutsLoading.set(false);
      },
      error: () => this.payoutsLoading.set(false),
    });
    this.storeOrdersLoading.set(true);
    this.storesApi.supplierOrders().subscribe({
      next: (response) => {
        this.storeOrders.set((response.data ?? []).filter((order) => (
          ['paid', 'processing', 'shipped'].includes(String(order.status))
        )));
        this.storeOrdersLoading.set(false);
      },
      error: () => this.storeOrdersLoading.set(false),
    });
  }

  protected startNew(): void {
    if (this.entryMode === 'manage') {
      void this.router.navigate(['/dashboard/products/sell']);
      return;
    }
    this.resetForm();
    this.tab.set('new');
  }

  private resetForm(): void {
    this.editingId.set(null);
    this.form.set({ ...EMPTY_FORM, sku: this.generateSku(EMPTY_FORM.category) });
    this.media.set([]);
    this.error.set(null);
    this.notice.set(null);
  }

  protected edit(product: ProductInterface): void {
    this.editingId.set(product._id);
    this.form.set({
      name: product.name ?? '',
      sku: product.sku || this.generateSku(product.category ?? 'Essentials'),
      category: product.category ?? 'Essentials',
      shortDesc: product.shortDesc ?? '',
      desc: product.desc ?? '',
      benefits: (product.benefits ?? []).join('\n'),
      howToUse: product.howToUse ?? '',
      deliveryNote: product.deliveryNote ?? '',
      stock: Number.isFinite(Number(product.stock)) ? Number(product.stock) : 0,
      supplierNetPrice: Number(product.supplierNetPrice) || null,
      retailPrice: Number(product.retailPrice) || null,
      state: product.location?.state ?? '',
      city: product.location?.city ?? '',
      area: product.location?.area ?? '',
      deliveryStates: (product.deliveryStates ?? []).join(', '),
    });
    this.media.set((product.media ?? []).map((item: any) => ({ ...item })));
    this.error.set(null);
    this.notice.set(null);
    this.tab.set('new');
  }

  protected stockValue(product: ProductInterface): number {
    const draft = this.stockDrafts()[product._id];
    return draft === undefined ? Math.max(Number(product.stock) || 0, 0) : Math.max(Number(draft) || 0, 0);
  }

  protected setStockDraft(productId: string, value: unknown): void {
    this.stockDrafts.update((drafts) => ({ ...drafts, [productId]: String(value ?? '') }));
  }

  protected async saveStock(product: ProductInterface): Promise<void> {
    if (this.saving()) return;
    const stock = this.stockValue(product);
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.productsApi.updatePartnerProduct(product._id, { stock }).toPromise();
      this.ui.success(`${product.name}: stock updated to ${stock}.`);
      this.loadProducts();
    } catch (err) {
      this.error.set(userError(err));
    } finally {
      this.saving.set(false);
    }
  }

  protected viewOrders(): void {
    this.tab.set('orders');
    this.loadOrders();
  }

  protected deleteEditing(): void {
    const product = this.products().find((row) => row._id === this.editingId());
    if (product) void this.deleteProduct(product);
  }

  protected async deleteProduct(product: ProductInterface): Promise<void> {
    if (this.deletingId() || this.saving()) return;
    const confirmed = typeof window === 'undefined'
      ? true
      : window.confirm(`Delete "${product.name}"? Store listings and available stock will be removed. If order history exists, the product is archived and its media is retained. Active orders or partner-held stock block deletion.`);
    if (!confirmed) return;
    this.deletingId.set(product._id);
    this.error.set(null);
    try {
      const response = await this.productsApi.deletePartnerProduct(product._id).toPromise();
      this.ui.success(response?.message ?? `${product.name} deleted.`);
      const wasEditing = this.editingId() === product._id;
      if (wasEditing) this.resetForm();
      if (this.entryMode === 'sell') {
        void this.router.navigate(['/dashboard/products/manage']);
      } else {
        this.tab.set('products');
        this.loadProducts();
      }
    } catch (err) {
      this.error.set(userError(err));
    } finally {
      this.deletingId.set(null);
    }
  }

  protected setField(field: keyof ProductForm, value: unknown): void {
    this.form.update((form) => ({
      ...form,
      [field]: field === 'stock' || field === 'supplierNetPrice' || field === 'retailPrice'
        ? (value === '' || value === null ? null : Number(value))
        : String(value ?? ''),
    }));
  }

  protected async saveDraft(): Promise<void> {
    if (this.saving() || this.uploading()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    const payload = this.payload();
    const id = this.editingId();
    try {
      const response = id
        ? await this.productsApi.updatePartnerProduct(id, payload).toPromise()
        : await this.productsApi.createPartnerProduct(payload).toPromise();
      const product = response?.data;
      if (!product) throw new Error('The server did not return the saved product.');
      this.editingId.set(product._id);
      this.media.set((product.media ?? []).map((item: any) => ({ ...item })));
      this.notice.set('Draft saved. Add media, then submit it for approval.');
      this.loadProducts();
    } catch (err) {
      this.error.set(userError(err));
    } finally {
      this.saving.set(false);
    }
  }

  protected async submit(): Promise<void> {
    if (this.saving() || this.uploading()) return;
    this.error.set(null);
    this.notice.set(null);
    this.saving.set(false);
    await this.saveDraft();
    if (this.error()) return;
    const id = this.editingId();
    if (!id) return;
    this.saving.set(true);
    try {
      await this.productsApi.submitPartnerProduct(id).toPromise();
      const message = 'Submitted for admin approval. You will see the status here.';
      if (this.entryMode === 'sell') {
        this.ui.success(message);
        void this.router.navigate(['/dashboard/products/manage']);
      } else {
        this.notice.set(message);
        this.loadProducts();
        this.tab.set('products');
      }
    } catch (err) {
      this.error.set(userError(err));
    } finally {
      this.saving.set(false);
    }
  }

  protected async uploadMedia(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length === 0 || this.uploading()) return;
    if (!this.editingId()) {
      await this.saveDraft();
    }
    const id = this.editingId();
    if (!id) return;
    this.uploading.set(true);
    this.error.set(null);
    try {
      for (const file of files.slice(0, 5 - this.media().length)) {
        const response = await this.productsApi.uploadPartnerMedia(id, file).toPromise();
        const item = response?.data;
        if (item) this.media.update((list) => [...list, { ...item }].slice(0, 5));
      }
      this.notice.set('Media uploaded. If this product was already approved, submit it for approval again.');
      this.loadProducts();
    } catch (err) {
      this.error.set(userError(err));
    } finally {
      this.uploading.set(false);
    }
  }

  protected async removeMedia(item: Record<string, any>): Promise<void> {
    const id = this.editingId();
    const mediaId = String(item?.['_id'] ?? item?.['id'] ?? '');
    if (!id || !mediaId) {
      this.media.update((list) => list.filter((entry) => entry !== item));
      return;
    }
    this.uploading.set(true);
    this.error.set(null);
    try {
      await this.productsApi.removePartnerMedia(id, mediaId).toPromise();
      this.media.update((list) => list.filter((entry) => entry !== item));
      this.notice.set('Media removed. If this product was already approved, submit it for approval again.');
      this.loadProducts();
    } catch (err) {
      this.error.set(userError(err));
    } finally {
      this.uploading.set(false);
    }
  }

  protected setCover(item: Record<string, any>): void {
    const list = [...this.media()];
    const index = list.indexOf(item);
    if (index <= 0) return;
    list.splice(index, 1);
    this.media.set([item, ...list]);
  }

  protected openOrder(order: Record<string, unknown>): void {
    this.activeOrder.set(order);
    this.courier.set('');
    this.trackingNumber.set('');
    this.trackingUrl.set('');
  }

  protected closeOrder(): void {
    this.activeOrder.set(null);
  }

  protected async fulfilOrder(): Promise<void> {
    const order = this.activeOrder();
    if (!order) return;
    const id = String(order['_id'] ?? order['id'] ?? '');
    if (!id) return;
    if (!this.courier().trim() || !this.trackingNumber().trim()) {
      this.ui.info('Add the courier and tracking number.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.productsApi.fulfilSupplierOrder(id, {
        courier: this.courier().trim(),
        trackingNumber: this.trackingNumber().trim(),
        trackingUrl: this.trackingUrl().trim(),
      }).toPromise();
      this.ui.success('Order fulfilled. Escrow will release after the buyer confirms delivery.');
      this.activeOrder.set(null);
      this.loadOrders();
    } catch (err) {
      this.error.set(userError(err));
    } finally {
      this.saving.set(false);
    }
  }

  protected openStoreOrder(order: Record<string, any>): void {
    this.activeStoreOrder.set(order);
    this.storeCourier.set(String(order['fulfilment']?.['courier'] ?? ''));
    this.storeTracking.set(String(order['fulfilment']?.['trackingNumber'] ?? ''));
    this.storeTrackingUrl.set(String(order['fulfilment']?.['trackingUrl'] ?? ''));
  }

  protected closeStoreOrder(): void {
    this.activeStoreOrder.set(null);
  }

  protected storeOrderActionLabel(order: Record<string, any>): string {
    const status = String(order['status'] ?? '');
    if (status === 'paid') return 'Start processing';
    if (status === 'processing') return 'Mark shipped';
    if (status === 'shipped') return 'Mark delivered';
    return 'Update';
  }

  protected async advanceStoreOrder(order: Record<string, any>): Promise<void> {
    const id = String(order['id'] ?? order['_id'] ?? '');
    if (!id) return;
    const status = String(order['status'] ?? '');
    let next = '';
    if (status === 'paid') next = 'processing';
    else if (status === 'processing') next = 'shipped';
    else if (status === 'shipped') next = 'delivered';
    if (!next) return;
    if (next === 'shipped' && (!this.storeCourier().trim() || !this.storeTracking().trim())) {
      this.openStoreOrder(order);
      this.ui.info('Add the courier and tracking number before marking shipped.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.storesApi.updateSupplierOrder(id, {
        status: next,
        courier: this.storeCourier().trim(),
        trackingNumber: this.storeTracking().trim(),
        trackingUrl: this.storeTrackingUrl().trim(),
      }).toPromise();
      this.ui.success(`Store order marked ${next}.`);
      this.activeStoreOrder.set(null);
      this.loadOrders();
    } catch (err) {
      this.error.set(userError(err));
    } finally {
      this.saving.set(false);
    }
  }

  protected storeOrderNumber(order: Record<string, any>): string {
    return String(order['orderNumber'] ?? order['reference'] ?? 'Order');
  }

  protected storeOrderItems(order: Record<string, any>): Array<Record<string, any>> {
    return (order['items'] as Array<Record<string, any>>) ?? [];
  }

  protected storeOrderTotal(order: Record<string, any>): number {
    return money(order['amounts']?.['total'] as number);
  }

  protected storeOrderCustomer(order: Record<string, any>): string {
    const customer = order['customer'] ?? {};
    return [customer['name'], customer['city'], customer['state']].filter(Boolean).join(' · ');
  }

  protected statusLabel(product: ProductInterface): string {
    const status = product.approvalStatus ?? 'draft';
    if (status === 'approved') return 'Live';
    if (status === 'pending') return 'Pending approval';
    if (status === 'rejected') return 'Rejected';
    if (status === 'suspended') return 'Suspended';
    return 'Draft';
  }

  protected statusTone(product: ProductInterface): string {
    const status = product.approvalStatus ?? 'draft';
    if (status === 'approved') return 'ok';
    if (status === 'pending') return 'warn';
    if (status === 'rejected' || status === 'suspended') return 'bad';
    return 'neutral';
  }

  protected cover(product: ProductInterface): string {
    const media = product.media ?? [];
    const image = media.find((item: any) => item.type !== 'video') ?? media[0];
    return String((image as any)?.url ?? product.img ?? '');
  }

  protected imageUrl(value: string): string {
    if (!value) return '';
    if (/^(https?:)?\/\//i.test(value) || value.startsWith('/')) return value;
    return `/img/products/${value}`;
  }

  protected hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }

  protected pricingStatus(product: ProductInterface): string {
    return String(product.supplierPricing?.['status'] ?? 'incomplete');
  }

  protected resellerMargin(product: ProductInterface): number {
    return money(product.supplierPricing?.['resellerMargin'] as number);
  }

  protected orderDate(order: Record<string, unknown>): string | Date | null {
    return (order['createdAt'] as string) ?? null;
  }

  protected orderNumber(order: Record<string, unknown>): string {
    return String(order['orderNumber'] ?? order['reference'] ?? 'Order');
  }

  protected orderTotal(order: Record<string, unknown>): number {
    return money(order['totalCost'] as number);
  }

  protected orderItems(order: Record<string, unknown>): Array<Record<string, any>> {
    return (order['products'] as Array<Record<string, any>>) ?? [];
  }

  protected payoutStatus(order: Record<string, unknown>): string {
    const escrow = order['escrow'] as Record<string, unknown> | undefined;
    switch (String(escrow?.['status'] ?? 'none')) {
      case 'released': return 'Payout released';
      case 'refunded': return 'Escrow refunded';
      case 'held': return 'Payout held for buyer protection';
      default: return 'No supplier escrow';
    }
  }

  protected payoutReleaseAt(order: Record<string, unknown>): string | Date | null {
    const escrow = order['escrow'] as Record<string, unknown> | undefined;
    return (escrow?.['releaseAt'] as string) ?? null;
  }

  private payload(): PartnerProductPayload {
    const form = this.form();
    return {
      name: form.name.trim(),
      sku: form.sku.trim(),
      category: form.category.trim() || 'Essentials',
      shortDesc: form.shortDesc.trim(),
      desc: form.desc.trim(),
      benefits: form.benefits.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 8),
      howToUse: form.howToUse.trim(),
      deliveryNote: form.deliveryNote.trim(),
      stock: Math.max(Number(form.stock) || 0, 0),
      supplierNetPrice: money(form.supplierNetPrice),
      retailPrice: money(form.retailPrice),
      location: {
        country: 'Nigeria',
        state: form.state.trim(),
        city: form.city.trim(),
        area: form.area.trim(),
      },
      deliveryStates: form.deliveryStates
        .split(',')
        .map((state) => state.trim())
        .filter(Boolean),
      media: this.media(),
    };
  }
}
