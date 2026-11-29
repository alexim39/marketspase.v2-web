import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';

type GuideCategory = 'buying' | 'payment' | 'delivery' | 'aftercare' | 'resale';
type CategoryKey = 'all' | GuideCategory;

type GuideStep = {
  title: string;
  body: string;
};

type Guide = {
  id: string;
  category: GuideCategory;
  categoryLabel: string;
  title: string;
  summary: string;
  icon: string;
  readTime: string;
  steps: GuideStep[];
  tip: string;
  actionLabel: string;
  actionIcon: string;
  actionLink: string;
};

type Faq = {
  id: string;
  question: string;
  answer: string;
};

const CATEGORIES: Array<{ key: CategoryKey; label: string }> = [
  { key: 'all', label: 'All guides' },
  { key: 'buying', label: 'Buying' },
  { key: 'payment', label: 'Payment' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'aftercare', label: 'Aftercare' },
  { key: 'resale', label: 'Resale' },
];

const GUIDES: Guide[] = [
  {
    id: 'choose',
    category: 'buying',
    categoryLabel: 'Buying',
    title: 'Choose the right product',
    summary: 'Know what it does, who it is for and whether it fits your routine.',
    icon: 'search',
    readTime: '2 min',
    steps: [
      { title: 'Start with the overview', body: 'Read the short summary, then open the full description for benefits, ingredients and usage notes.' },
      { title: 'Check the fit', body: 'Make sure the product suits your needs, routine and any sensitivities before you order.' },
      { title: 'Ask before you guess', body: 'If a detail is unclear, contact support. It is easier to ask now than to return an item later.' },
    ],
    tip: 'Buying for someone else? Check sensitivities and preferences before choosing.',
    actionLabel: 'Browse products',
    actionIcon: 'storefront',
    actionLink: '/dashboard/products',
  },
  {
    id: 'stock',
    category: 'buying',
    categoryLabel: 'Buying',
    title: 'Check stock and price',
    summary: 'Understand availability, partner pricing and the total before you pay.',
    icon: 'inventory_2',
    readTime: '2 min',
    steps: [
      { title: 'Read the stock label', body: 'The product page shows whether an item is available now or currently out of stock.' },
      { title: 'Know your price', body: 'Personal orders use the regular price. Resale orders show the partner price and suggested retail separately.' },
      { title: 'Review the cart', body: 'Confirm quantities, delivery details and the final total before checkout.' },
    ],
    tip: 'Prices and availability can change, so confirm everything in the cart at checkout.',
    actionLabel: 'Shop products',
    actionIcon: 'storefront',
    actionLink: '/dashboard/products',
  },
  {
    id: 'wallet',
    category: 'payment',
    categoryLabel: 'Payment',
    title: 'Pay from your wallet',
    summary: 'Product orders settle from your MarketSpase wallet—no card details at checkout.',
    icon: 'account_balance_wallet',
    readTime: '2 min',
    steps: [
      { title: 'Top up first', body: 'Add money to your wallet so your available balance covers the order total.' },
      { title: 'Review the order', body: 'Check every item, quantity and delivery address before confirming payment.' },
      { title: 'Confirm in one step', body: 'The order total is deducted from your wallet and your order appears in My orders.' },
    ],
    tip: 'Keep a small buffer in your wallet for delivery and any applicable fees.',
    actionLabel: 'Top up wallet',
    actionIcon: 'add_card',
    actionLink: '/dashboard/wallet/deposit',
  },
  {
    id: 'delivery',
    category: 'delivery',
    categoryLabel: 'Delivery',
    title: 'Follow your delivery',
    summary: 'Track an order from confirmation to fulfilment and know where it is going.',
    icon: 'local_shipping',
    readTime: '2 min',
    steps: [
      { title: 'After payment', body: 'Your order appears in My orders with a Pending status while it is being prepared.' },
      { title: 'Watch the status', body: 'The order moves to Fulfilled when delivery is completed. Cancelled orders are refunded to your wallet.' },
      { title: 'Check the address', body: 'Deliveries use the address on your profile. Keep it current before you check out.' },
    ],
    tip: 'If the status has not changed after the expected window, contact support with the order number.',
    actionLabel: 'Open My orders',
    actionIcon: 'package_2',
    actionLink: '/dashboard/products/order-history',
  },
  {
    id: 'care',
    category: 'aftercare',
    categoryLabel: 'Aftercare',
    title: 'Use and care',
    summary: 'Get the best from your product and know what to do if something is not right.',
    icon: 'spa',
    readTime: '2 min',
    steps: [
      { title: 'Follow the pack', body: 'Use the product as directed and keep the pack and instructions for reference.' },
      { title: 'Store it properly', body: 'Keep it away from heat, moisture and children, following any storage guidance on the label.' },
      { title: 'Report problems early', body: 'If you react badly, stop and seek advice. For damaged or wrong items, contact support immediately.' },
    ],
    tip: 'Keep the product and packaging until your issue is fully resolved.',
    actionLabel: 'Contact support',
    actionIcon: 'support_agent',
    actionLink: '/dashboard/support/ticket',
  },
  {
    id: 'resale',
    category: 'resale',
    categoryLabel: 'Resale',
    title: 'Buy for resale',
    summary: 'Stock at partner price, set your retail price and keep the difference.',
    icon: 'storefront',
    readTime: '3 min',
    steps: [
      { title: 'Unlock partner pricing', body: 'Verify your partner account to see wholesale prices and suggested retail prices.' },
      { title: 'Buy at partner price', body: 'Resale items are paid from your wallet at the partner price shown in the Resell hub.' },
      { title: 'Sell at your price', body: 'Use the full product page to sell or share the ready-made caption. Your retail margin is yours.' },
    ],
    tip: 'Your margin is trade income, not a commission. MarketSpase does not charge it.',
    actionLabel: 'Open Resell hub',
    actionIcon: 'trending_up',
    actionLink: '/dashboard/products/resell',
  },
];

const FAQS: Faq[] = [
  {
    id: 'delivery',
    question: 'How does delivery work?',
    answer: 'Orders are processed after payment. Physical products go to the delivery address on your profile, while digital products and guides appear in your account.',
  },
  {
    id: 'cancel',
    question: 'Can I cancel an order?',
    answer: 'While an order is Pending, contact support to cancel it. Cancelled orders are refunded to your wallet in full. Once Fulfilled, ask support about a return.',
  },
  {
    id: 'damaged',
    question: 'What if a product arrives damaged?',
    answer: 'Open My orders, find the order and contact support with your order number and photos. Keep the product and packaging until the issue is resolved.',
  },
  {
    id: 'card',
    question: 'Do I need a card to pay?',
    answer: 'No. Product orders are paid from your MarketSpase wallet. You can top up at any time from the Wallet area.',
  },
];

/**
 * Native mobile product handbook.
 *
 * Searchable, categorised guides with progressive disclosure, a visual order
 * journey, quick answers and direct support actions.
 */
@Component({
  selector: 'async-product-guides-mobile',
  templateUrl: './product-guides.component.html',
  styleUrls: ['./product-guides.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterModule, MobilePageShellComponent],
})
export class ProductGuidesMobileComponent {
  protected readonly guideCount = GUIDES.length;
  protected readonly faqs = FAQS;

  protected readonly query = signal('');
  protected readonly activeCategory = signal<CategoryKey>('all');
  protected readonly expandedId = signal<string | null>('choose');

  protected readonly categories = computed(() => CATEGORIES.map((category) => ({
    ...category,
    count: category.key === 'all'
      ? GUIDES.length
      : GUIDES.filter((guide) => guide.category === category.key).length,
  })));

  protected readonly activeCategoryLabel = computed(() => (
    CATEGORIES.find((category) => category.key === this.activeCategory())?.label ?? 'All guides'
  ));

  protected readonly filteredGuides = computed(() => {
    const query = this.query().trim().toLowerCase();
    const category = this.activeCategory();

    return GUIDES.filter((guide) => (
      (category === 'all' || guide.category === category) && this.matchesQuery(guide, query)
    ));
  });

  protected setCategory(category: CategoryKey): void {
    this.activeCategory.set(category);
    const query = this.query().trim().toLowerCase();
    const first = GUIDES.find((guide) => (
      (category === 'all' || guide.category === category) && this.matchesQuery(guide, query)
    ));
    this.expandedId.set(first?.id ?? null);
  }

  protected setQuery(value: unknown): void {
    this.query.set(String(value ?? ''));
  }

  protected clearQuery(): void {
    this.query.set('');
  }

  protected clearFilters(): void {
    this.query.set('');
    this.activeCategory.set('all');
    this.expandedId.set('choose');
  }

  protected toggleGuide(id: string): void {
    this.expandedId.update((current) => current === id ? null : id);
  }

  private matchesQuery(guide: Guide, query: string): boolean {
    if (!query) return true;
    const haystack = [
      guide.title,
      guide.summary,
      guide.categoryLabel,
      guide.tip,
      ...guide.steps.flatMap((step) => [step.title, step.body]),
    ].join(' ').toLowerCase();
    return haystack.includes(query);
  }
}
