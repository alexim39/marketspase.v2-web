import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, OnInit, computed, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { SeoService } from '../../_common/services/seo.service';

export type SupportCategory = 'orders' | 'delivery' | 'returns' | 'payments' | 'partners' | 'account';

export interface SupportTopic {
  title: string;
  body: string;
  icon: string;
  action: string;
  faqId?: string;
  href?: string;
  external?: boolean;
}

export interface SupportFaq {
  id: string;
  category: SupportCategory;
  question: string;
  answer: string;
}

export const SUPPORT_TOPICS: SupportTopic[] = [
  {
    title: 'Where is my order?',
    body: 'Find the partner’s tracking link and see what to do if delivery is running late.',
    icon: 'local_shipping',
    action: 'Track my order',
    faqId: 'where-is-my-order',
  },
  {
    title: 'Start a return',
    body: 'Check the store’s return policy and the right way to raise a return with the partner.',
    icon: 'assignment_return',
    action: 'See return steps',
    faqId: 'how-do-i-return-an-item',
  },
  {
    title: 'Payment help',
    body: 'A failed payment, a pending order or a charge you do not recognise.',
    icon: 'credit_card',
    action: 'Fix a payment',
    faqId: 'payment-failed-but-money-left',
  },
  {
    title: 'Open your own store',
    body: 'Activate a partner account, stock your shelf and share your store link.',
    icon: 'add_business',
    action: 'Become a partner',
    href: '/partner/signup',
    external: true,
  },
];

export const SUPPORT_FAQS: SupportFaq[] = [
  {
    id: 'where-is-my-order',
    category: 'orders',
    question: 'Where is my order?',
    answer: 'Your order confirmation contains the partner’s tracking link and order reference. The partner prepares and ships the order, so start by checking that link. If the tracking has not moved for more than 48 hours, contact the partner from their store page with your order number.',
  },
  {
    id: 'how-do-i-track-my-order',
    category: 'orders',
    question: 'How do I track my order?',
    answer: 'Open the order confirmation email or SMS and use the tracking link or the “Track order” button. Tracking updates appear as the partner processes, ships and delivers your order.',
  },
  {
    id: 'can-i-change-my-delivery-address',
    category: 'orders',
    question: 'Can I change my delivery address?',
    answer: 'Contact the partner immediately from their store page. Address changes are only possible before the order is processed or handed to the courier. Once it has shipped, the partner may not be able to change it.',
  },
  {
    id: 'my-order-is-late',
    category: 'orders',
    question: 'My order is late. What should I do?',
    answer: 'Check the tracking link first. If it shows no movement, contact the partner with your order number and delivery address. If the partner does not resolve it, raise a support ticket and include the order reference.',
  },
  {
    id: 'who-delivers-my-order',
    category: 'delivery',
    question: 'Who delivers my order?',
    answer: 'Each independent partner arranges fulfilment and delivery for their own store. Delivery method, fee and estimated window are shown at checkout before you pay.',
  },
  {
    id: 'how-much-is-delivery',
    category: 'delivery',
    question: 'How much does delivery cost?',
    answer: 'Delivery is set by the individual store and is shown at checkout. Some partners offer free delivery; others charge based on your location.',
  },
  {
    id: 'how-do-i-return-an-item',
    category: 'returns',
    question: 'How do I return an item?',
    answer: 'Check the return policy on the store page, then contact the partner with your order number and the reason for the return. Keep the product and packaging in the condition required by the store until the return is accepted.',
  },
  {
    id: 'when-will-i-get-my-refund',
    category: 'returns',
    question: 'When will I get my refund?',
    answer: 'Once the partner approves the return and receives the item, the refund is processed back to your original payment method. Bank processing times vary after the refund is released.',
  },
  {
    id: 'is-checkout-secure',
    category: 'payments',
    question: 'Is checkout secure?',
    answer: 'Payments are processed securely. Card details are handled by the payment provider and are not stored by individual partner stores.',
  },
  {
    id: 'payment-failed-but-money-left',
    category: 'payments',
    question: 'My payment failed but money left my account.',
    answer: 'Do not retry immediately. A failed or abandoned payment can appear as a temporary hold and usually reverses automatically. If it has not reversed, contact support with the payment reference, amount and time of the transaction.',
  },
  {
    id: 'why-is-my-order-pending',
    category: 'payments',
    question: 'Why is my order still pending?',
    answer: 'Pending usually means the payment confirmation or the partner’s processing step is still in progress. Check your order confirmation for the current status before contacting the partner or support.',
  },
  {
    id: 'how-do-i-open-a-store',
    category: 'partners',
    question: 'How do I open my own store?',
    answer: 'Create or sign in to a MarketSpase partner account, complete activation, choose resale products and publish your storefront. Your store link is then ready to share with customers.',
  },
  {
    id: 'how-do-i-manage-store-orders',
    category: 'partners',
    question: 'How do I manage store orders?',
    answer: 'Use the partner platform to process orders, add tracking and mark delivery. Your public storefront is separate from the partner dashboard, so customers only see the shop you publish.',
  },
  {
    id: 'how-do-i-contact-support',
    category: 'account',
    question: 'How do I contact MarketSpase support?',
    answer: 'Open a support ticket from the partner platform and include the store name, order number and a clear description of the issue. For pre-purchase questions, use the store’s contact options on its storefront.',
  },
  {
    id: 'what-details-should-i-send',
    category: 'account',
    question: 'What details should I include in a support request?',
    answer: 'Include your order number, the store name, the email or phone used at checkout, what happened, and any payment reference or screenshot that helps explain the issue.',
  },
  {
    id: 'how-do-i-reset-my-password',
    category: 'account',
    question: 'How do I reset my partner password?',
    answer: 'Use the “Partner sign in” link, choose the password reset option and follow the instructions sent to your registered email address.',
  },
];

const CATEGORY_LABELS: Record<SupportCategory, string> = {
  orders: 'Orders',
  delivery: 'Delivery',
  returns: 'Returns & refunds',
  payments: 'Payments',
  partners: 'Partner stores',
  account: 'Account & support',
};

@Directive()
export abstract class StoreSupportBase implements OnInit {
  private readonly seo = inject(SeoService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly platformUrl = String((environment as { platformUrl?: string }).platformUrl ?? '')
    .replace(/\/+$/, '');
  protected readonly topics = SUPPORT_TOPICS;
  protected readonly faqs = SUPPORT_FAQS;
  protected readonly query = signal('');
  protected readonly category = signal<'all' | SupportCategory>('all');
  protected readonly openFaqId = signal<string | null>(null);
  protected readonly categories = computed(() => [
    { value: 'all' as const, label: 'All topics', count: this.faqs.length },
    ...(Object.keys(CATEGORY_LABELS) as SupportCategory[]).map((value) => ({
      value,
      label: CATEGORY_LABELS[value],
      count: this.faqs.filter((faq) => faq.category === value).length,
    })),
  ]);
  protected readonly filteredFaqs = computed(() => {
    const query = this.query().trim().toLowerCase();
    const category = this.category();
    return this.faqs.filter((faq) => {
      if (category !== 'all' && faq.category !== category) return false;
      if (!query) return true;
      return `${faq.question} ${faq.answer}`.toLowerCase().includes(query);
    });
  });
  protected readonly activeCategoryLabel = computed(() => (
    this.category() === 'all' ? 'All topics' : CATEGORY_LABELS[this.category() as SupportCategory]
  ));
  protected readonly hasFilters = computed(() => Boolean(this.query().trim()) || this.category() !== 'all');
  protected readonly contactUrl = `${this.platformUrl}/dashboard/support/ticket`;

  ngOnInit(): void {
    this.seo.setPage({
      title: 'Support | MarketSpase Store',
      description: 'Get help with a MarketSpase Store order, a partner store, delivery, returns, payments or opening your own shop.',
      path: '/support',
    });
    this.seo.setJsonLd('store-support-faq', {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: this.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: { '@type': 'Answer', text: faq.answer },
      })),
    });
    this.destroyRef.onDestroy(() => this.seo.clearJsonLd('store-support-faq'));
  }

  protected setQuery(value: unknown): void {
    const next = String(value ?? '');
    this.query.set(next);
    if (next.trim()) this.category.set('all');
  }

  protected selectCategory(value: 'all' | SupportCategory): void {
    this.category.set(value);
  }

  protected clearFilters(): void {
    this.query.set('');
    this.category.set('all');
  }

  protected toggleFaq(id: string): void {
    this.openFaqId.set(this.openFaqId() === id ? null : id);
  }

  protected openTopicFaq(id: string | undefined): void {
    if (!id) return;
    const faq = this.faqs.find((item) => item.id === id);
    if (!faq) return;
    this.query.set('');
    this.category.set(faq.category);
    this.openFaqId.set(id);
    this.document.getElementById('support-faqs')?.scrollIntoView({ block: 'start' });
  }

  protected isOpen(id: string): boolean {
    return this.openFaqId() === id;
  }

  protected topicHref(topic: SupportTopic): string {
    const href = String(topic.href ?? '');
    if (!href) return '#';
    return /^https?:\/\//i.test(href) ? href : `${this.platformUrl}${href}`;
  }

  protected faqCategoryLabel(faq: SupportFaq): string {
    return CATEGORY_LABELS[faq.category];
  }
}
