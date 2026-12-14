import { Injectable, computed, signal } from '@angular/core';

export interface StoreCartItem {
  lineKey: string;
  storeProductId: string;
  productId: string;
  name: string;
  image: string;
  category: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  stock: number;
  supplierType?: 'platform' | 'partner';
  supplierId?: string | null;
  supplierName?: string;
  fulfilmentMode?: 'store' | 'supplier_drop_ship';
}

export const cartLineKey = (storeProductId: string, variantId = ''): string => (
  `${String(storeProductId)}:${String(variantId ?? '')}`
);

export interface StoreCartGroup {
  key: string;
  label: string;
  items: StoreCartItem[];
  subtotal: number;
  count: number;
}

export interface StoreCart {
  storeSlug: string;
  storeName: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  pickupEnabled: boolean;
  pickupAddress: string;
  deliveryEstimate: string;
  deliveryZones: Array<{ states: string[]; fee: number }>;
  paused: boolean;
  pauseNote: string;
  items: StoreCartItem[];
  /** Stable key for one checkout attempt; rotated whenever the cart changes. */
  checkoutKey: string;
}

export type AddToCartResult =
  | { added: true; quantity: number }
  | { added: false; reason: 'different-store' | 'out-of-stock' | 'limit' | 'paused'; currentStore?: string; quantity?: number };

const STORAGE_KEY = 'ms_store_cart_v1';
const EMPTY_CART: StoreCart = {
  storeSlug: '',
  storeName: '',
  deliveryFee: 0,
  freeDeliveryThreshold: 0,
  pickupEnabled: false,
  pickupAddress: '',
  deliveryEstimate: '',
  deliveryZones: [],
  paused: false,
  pauseNote: '',
  items: [],
  checkoutKey: '',
};

const newCheckoutKey = (): string => {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch { /* fall through */ }
  return `ck_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
};

const readCart = (): StoreCart => {
  if (typeof localStorage === 'undefined') return { ...EMPTY_CART, items: [] };
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<StoreCart> | null;
    if (!parsed || !Array.isArray(parsed.items)) return { ...EMPTY_CART, items: [] };
    return {
      storeSlug: String(parsed.storeSlug ?? ''),
      storeName: String(parsed.storeName ?? ''),
      deliveryFee: Math.max(Number(parsed.deliveryFee) || 0, 0),
      freeDeliveryThreshold: Math.max(Number(parsed.freeDeliveryThreshold) || 0, 0),
      pickupEnabled: parsed.pickupEnabled === true,
      pickupAddress: String(parsed.pickupAddress ?? ''),
      deliveryEstimate: String(parsed.deliveryEstimate ?? ''),
      deliveryZones: Array.isArray(parsed.deliveryZones)
        ? parsed.deliveryZones
          .filter((zone) => zone && Array.isArray(zone.states))
          .map((zone) => ({
            states: zone.states.map((state) => String(state ?? '').trim()).filter(Boolean),
            fee: Math.max(Number(zone.fee) || 0, 0),
          }))
        : [],
      paused: parsed.paused === true,
      pauseNote: String(parsed.pauseNote ?? ''),
      checkoutKey: String(parsed.checkoutKey ?? ''),
      items: parsed.items
        .filter((item): item is StoreCartItem => Boolean(item) && typeof item === 'object')
        .map((item) => ({
          lineKey: String(item.lineKey || cartLineKey(String(item.storeProductId ?? ''), String(item.variantId ?? ''))),
          storeProductId: String(item.storeProductId ?? ''),
          productId: String(item.productId ?? ''),
          name: String(item.name ?? ''),
          image: String(item.image ?? ''),
          category: String(item.category ?? 'Essentials'),
          variantId: String(item.variantId ?? ''),
          variantLabel: String(item.variantLabel ?? ''),
          unitPrice: Math.max(Number(item.unitPrice) || 0, 0),
          quantity: Math.max(Math.floor(Number(item.quantity) || 0), 1),
          stock: Math.max(Math.floor(Number(item.stock) || 0), 0),
          supplierType: (item.supplierType === 'partner' ? 'partner' : 'platform') as 'platform' | 'partner',
          supplierId: item.supplierId ? String(item.supplierId) : null,
          supplierName: String(item.supplierName ?? ''),
          fulfilmentMode: (item.fulfilmentMode === 'supplier_drop_ship' ? 'supplier_drop_ship' : 'store') as 'store' | 'supplier_drop_ship',
        }))
        .filter((item) => item.storeProductId && item.quantity > 0),
    };
  } catch {
    return { ...EMPTY_CART, items: [] };
  }
};

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly state = signal<StoreCart>(readCart());

  readonly cart = this.state.asReadonly();
  readonly items = computed(() => this.state().items);
  readonly storeName = computed(() => this.state().storeName);
  readonly storeSlug = computed(() => this.state().storeSlug);
  readonly pickupEnabled = computed(() => this.state().pickupEnabled === true);
  readonly pickupAddress = computed(() => this.state().pickupAddress);
  readonly deliveryEstimate = computed(() => this.state().deliveryEstimate);
  readonly deliveryZones = computed(() => this.state().deliveryZones);
  readonly paused = computed(() => this.state().paused === true);
  readonly pauseNote = computed(() => this.state().pauseNote);
  readonly isEmpty = computed(() => this.state().items.length === 0);
  readonly itemCount = computed(() => (
    this.state().items.reduce((sum, item) => sum + item.quantity, 0)
  ));
  readonly subtotal = computed(() => (
    this.state().items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  ));
  readonly groups = computed<StoreCartGroup[]>(() => {
    const groups = new Map<string, StoreCartGroup>();
    for (const item of this.state().items) {
      const partner = item.supplierType === 'partner';
      const key = partner ? `partner:${String(item.supplierId ?? '')}` : 'platform';
      const label = partner
        ? (item.supplierName || 'Partner supplier')
        : 'MarketSpase';
      const group = groups.get(key) ?? { key, label, items: [], subtotal: 0, count: 0 };
      group.items.push(item);
      group.subtotal += item.unitPrice * item.quantity;
      group.count += item.quantity;
      groups.set(key, group);
    }
    return [...groups.values()];
  });
  readonly supplierConflict = computed(() => this.groups().length > 1);
  readonly baseDeliveryFee = computed(() => (this.isEmpty() ? 0 : this.state().deliveryFee));
  readonly freeDeliveryThreshold = computed(() => (
    this.isEmpty() ? 0 : this.state().freeDeliveryThreshold
  ));
  readonly freeDeliveryRemaining = computed(() => {
    const threshold = this.freeDeliveryThreshold();
    if (threshold <= 0) return 0;
    return Math.max(threshold - this.subtotal(), 0);
  });
  readonly freeDeliveryEligible = computed(() => (
    this.freeDeliveryThreshold() > 0 && this.freeDeliveryRemaining() <= 0
  ));
  readonly deliveryFee = computed(() => (
    this.isEmpty() || this.freeDeliveryEligible() ? 0 : this.baseDeliveryFee()
  ));
  readonly total = computed(() => this.subtotal() + this.deliveryFee());

  deliveryFeeForState(state: string): number {
    if (this.isEmpty() || this.freeDeliveryEligible()) return 0;
    const clean = String(state ?? '').trim().toLowerCase();
    const zone = this.deliveryZones().find((entry) => (
      entry.states.some((value) => String(value ?? '').trim().toLowerCase() === clean)
    ));
    return zone ? Math.max(Number(zone.fee) || 0, 0) : this.baseDeliveryFee();
  }

  addItem(
    item: Omit<StoreCartItem, 'quantity' | 'lineKey'>,
    store: {
      slug: string;
      name: string;
      deliveryFee: number;
      freeDeliveryThreshold?: number;
      pickupEnabled?: boolean;
      pickupAddress?: string;
      deliveryEstimate?: string;
      deliveryZones?: Array<{ states: string[]; fee: number }>;
      paused?: boolean;
      pauseNote?: string;
    },
    quantity = 1,
  ): AddToCartResult {
    if (store.paused === true) return { added: false, reason: 'paused' };
    const current = this.state();
    if (current.storeSlug && current.storeSlug !== store.slug) {
      return { added: false, reason: 'different-store', currentStore: current.storeName };
    }
    if (item.stock <= 0) return { added: false, reason: 'out-of-stock' };

    const lineKey = cartLineKey(item.storeProductId, item.variantId);
    const existing = current.items.find((line) => line.lineKey === lineKey);
    const nextQuantity = (existing?.quantity ?? 0) + Math.max(Math.floor(quantity) || 1, 1);
    if (nextQuantity > item.stock) {
      return { added: false, reason: 'limit', quantity: item.stock };
    }

    const nextItems = existing
      ? current.items.map((line) => (
          line.lineKey === lineKey
            ? { ...line, quantity: nextQuantity, stock: item.stock, unitPrice: item.unitPrice }
            : line
        ))
      : [...current.items, { ...item, lineKey, quantity: nextQuantity }];

    this.commit({
      storeSlug: store.slug,
      storeName: store.name,
      deliveryFee: Math.max(Number(store.deliveryFee) || 0, 0),
      freeDeliveryThreshold: Math.max(Number(store.freeDeliveryThreshold) || 0, 0),
      pickupEnabled: store.pickupEnabled === true,
      pickupAddress: String(store.pickupAddress ?? ''),
      deliveryEstimate: String(store.deliveryEstimate ?? ''),
      deliveryZones: Array.isArray(store.deliveryZones) ? store.deliveryZones : [],
      paused: false,
      pauseNote: '',
      items: nextItems,
      checkoutKey: '',
    });
    return { added: true, quantity: nextQuantity };
  }

  setQuantity(lineKey: string, quantity: number): void {
    const next = Math.floor(Number(quantity));
    if (!Number.isFinite(next)) return;
    if (next <= 0) {
      this.remove(lineKey);
      return;
    }
    const current = this.state();
    const nextItems = current.items.map((item) => (
      item.lineKey === lineKey
        ? { ...item, quantity: Math.min(next, Math.max(item.stock, 1)) }
        : item
    ));
    this.commit({ ...current, items: nextItems });
  }

  increment(lineKey: string): void {
    const item = this.state().items.find((line) => line.lineKey === lineKey);
    if (item) this.setQuantity(lineKey, item.quantity + 1);
  }

  decrement(lineKey: string): void {
    const item = this.state().items.find((line) => line.lineKey === lineKey);
    if (item) this.setQuantity(lineKey, item.quantity - 1);
  }

  remove(lineKey: string): void {
    const current = this.state();
    const nextItems = current.items.filter((item) => item.lineKey !== lineKey);
    this.commit(nextItems.length === 0 ? { ...EMPTY_CART, items: [] } : { ...current, items: nextItems });
  }

  /** Remove only the lines that were paid, keeping other supplier groups in the cart. */
  removeItems(lineKeys: string[]): void {
    const ids = new Set(lineKeys.map(String));
    const current = this.state();
    const nextItems = current.items.filter((item) => !ids.has(item.lineKey));
    this.commit(nextItems.length === 0 ? { ...EMPTY_CART, items: [] } : { ...current, items: nextItems });
  }

  clear(): void {
    this.commit({ ...EMPTY_CART, items: [] }, { keepCheckoutKey: true });
  }

  /**
   * Return the key for this checkout attempt, creating one on first submit.
   * Retries reuse it; a cart change rotates it so a new attempt cannot replay
   * an earlier cancelled order.
   */
  ensureCheckoutKey(): string {
    const current = this.state();
    if (current.checkoutKey) return current.checkoutKey;
    const key = newCheckoutKey();
    this.commit({ ...current, checkoutKey: key }, { keepCheckoutKey: true });
    return key;
  }

  /** Called after a cancelled/expired payment so the next attempt is fresh. */
  resetCheckoutKey(): void {
    this.commit({ ...this.state(), checkoutKey: newCheckoutKey() }, { keepCheckoutKey: true });
  }

  private commit(cart: StoreCart, { keepCheckoutKey = false } = {}): void {
    const next: StoreCart = {
      ...cart,
      checkoutKey: keepCheckoutKey ? String(cart.checkoutKey ?? '') : (cart.items.length ? newCheckoutKey() : ''),
    };
    this.state.set(next);
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable in private mode. The in-memory cart still works.
    }
  }
}
