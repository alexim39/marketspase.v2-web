import { CartService, cartLineKey } from './cart.service';

const store = { slug: 'ada', name: 'Ada Store', deliveryFee: 1500 };
const coffee = {
  storeProductId: 'listing-1',
  productId: 'product-1',
  name: 'Liven Coffee',
  image: 'liven-coffee.PNG',
  category: 'Wellness drinks',
  variantId: '',
  variantLabel: '',
  unitPrice: 18000,
  stock: 5,
};

describe('CartService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('adds items, counts quantities and totals delivery once', () => {
    const cart = new CartService();
    expect(cart.addItem(coffee, store).added).toBeTrue();
    expect(cart.addItem(coffee, store).added).toBeTrue();

    expect(cart.itemCount()).toBe(2);
    expect(cart.subtotal()).toBe(36000);
    expect(cart.deliveryFee()).toBe(1500);
    expect(cart.total()).toBe(37500);
  });

  it('keeps one store per cart', () => {
    const cart = new CartService();
    cart.addItem(coffee, store);
    const result = cart.addItem(
      { ...coffee, storeProductId: 'listing-2', name: 'Perfect White' },
      { slug: 'another', name: 'Another Store', deliveryFee: 0 },
    );

    expect(result.added).toBeFalse();
    if (!result.added) expect(result.reason).toBe('different-store');
    expect(cart.storeSlug()).toBe('ada');
    expect(cart.items().length).toBe(1);
  });

  it('never increments past available stock', () => {
    const cart = new CartService();
    const limited = { ...coffee, stock: 1 };
    expect(cart.addItem(limited, store).added).toBeTrue();
    const second = cart.addItem(limited, store);

    expect(second.added).toBeFalse();
    if (!second.added) expect(second.reason).toBe('limit');
    expect(cart.itemCount()).toBe(1);
  });

  it('clears the store when the last line is removed', () => {
    const cart = new CartService();
    cart.addItem(coffee, store);
    cart.remove(cartLineKey(coffee.storeProductId, coffee.variantId));

    expect(cart.isEmpty()).toBeTrue();
    expect(cart.storeSlug()).toBe('');
    expect(cart.deliveryFee()).toBe(0);
  });

  it('groups mixed suppliers and removes only the paid supplier lines', () => {
    const cart = new CartService();
    cart.addItem({
      ...coffee,
      supplierType: 'partner',
      supplierId: 'supplier-a',
      supplierName: 'Supplier A',
    }, store);
    cart.addItem({
      ...coffee,
      storeProductId: 'listing-2',
      productId: 'product-2',
      name: 'Store Product',
      supplierType: 'platform',
      supplierId: null,
      supplierName: 'MarketSpase',
    }, store);

    expect(cart.supplierConflict()).toBeTrue();
    expect(cart.groups().length).toBe(2);
    expect(cart.groups().map((group) => group.label)).toEqual(['Supplier A', 'MarketSpase']);

    cart.removeItems([cartLineKey('listing-1', '')]);
    expect(cart.items().length).toBe(1);
    expect(cart.items()[0].storeProductId).toBe('listing-2');
    expect(cart.supplierConflict()).toBeFalse();
  });

  it('keeps two option values of the same product as separate cart lines', () => {
    const cart = new CartService();
    cart.addItem({ ...coffee, variantId: 'small', variantLabel: 'Small', stock: 3 }, store);
    cart.addItem({ ...coffee, variantId: 'large', variantLabel: 'Large', stock: 2 }, store);

    expect(cart.items().length).toBe(2);
    expect(cart.items().map((item) => item.variantLabel)).toEqual(['Small', 'Large']);
    expect(cart.itemCount()).toBe(2);
    expect(cart.groups().length).toBe(1);
  });
});
