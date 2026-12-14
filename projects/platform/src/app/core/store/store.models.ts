export type StoreStatus = 'draft' | 'published' | 'suspended';
export type StoreListingStatus = 'draft' | 'published' | 'paused';

export interface StoreProfile {
  id: string;
  slug: string;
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
  deliveryZones: Array<{ states: string[]; fee: number }>;
  returnPolicy: string;
  paused: boolean;
  pauseNote: string;
  recoveryEnabled: boolean;
  recoveryDelayHours: number;
  reviewRequestEnabled: boolean;
  reviewRequestDelayDays: number;
  lowStockAlertsEnabled: boolean;
  status: StoreStatus;
  autoPublish: boolean;
  productCount?: number;
  categories?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface StoreProduct {
  id: string;
  productId: string;
  name: string;
  image: string;
  images: string[];
  category: string;
  shortDesc: string;
  retailPrice: number;
  compareAtPrice: number;
  optionName: string;
  optionName2?: string;
  variants: Array<{
    id: string;
    value: string;
    value2?: string;
    price: number;
    compareAtPrice: number;
    stock: number;
    soldCount: number;
    media?: Array<{
      type: 'image' | 'video';
      url: string;
      thumbnailUrl?: string;
      width?: number | null;
      height?: number | null;
      duration?: number | null;
      order?: number;
    }>;
  }>;
  stock: number;
  lowStockThreshold: number;
  soldCount: number;
  ratingAvg: number;
  ratingCount: number;
  views?: number;
  revenue?: number;
  paidUnits?: number;
  status: StoreListingStatus;
  supplier?: {
    id: string | null;
    name?: string;
    type: 'platform' | 'partner';
    fulfilmentMode: 'store' | 'supplier_drop_ship';
  };
  fulfilmentMode?: 'store' | 'supplier_drop_ship';
  createdAt?: string;
  updatedAt?: string;
}

export interface StoreCounts {
  published: number;
  draft: number;
  paused: number;
  pendingReceipts: number;
}

export interface StoreReceiptItem {
  productId: string;
  name: string;
  image: string;
  quantity: number;
  partnerPrice: number;
  suggestedRetail: number;
}

export interface StoreReceipt {
  id: string;
  orderNumber: string;
  orderStatus: string;
  totalCost: number;
  createdAt: string;
  receivedAt: string | null;
  items: StoreReceiptItem[];
}

export interface MyStoreEnvelope {
  success: boolean;
  message?: string;
  data: {
    store: StoreProfile;
    counts: StoreCounts;
  };
}

export interface StoreProductsEnvelope {
  success: boolean;
  message?: string;
  data: StoreProduct[];
}

export interface StoreProductImportResult {
  updated: number;
  total: number;
  errors: Array<{ row: number; message: string }>;
}

export interface StoreProductImportEnvelope {
  success: boolean;
  message?: string;
  data: StoreProductImportResult;
}

export interface StoreReceiptsEnvelope {
  success: boolean;
  message?: string;
  data: StoreReceipt[];
}

export interface StoreProfileEnvelope {
  success: boolean;
  message?: string;
  data: StoreProfile;
}

export interface StoreProductEnvelope {
  success: boolean;
  message?: string;
  data: StoreProduct;
}

export interface StoreReceiptConfirmEnvelope {
  success: boolean;
  message?: string;
  data: {
    orderNumber: string;
    credited: number;
    listings: StoreProduct[];
  };
}

export interface StoreOrderSummary {
  id: string;
  reference: string;
  orderNumber: string;
  store: {
    id: string;
    slug: string;
    name: string;
  };
  supplier?: {
    id: string | null;
    name?: string;
    type: 'platform' | 'partner';
    fulfilmentMode: 'store' | 'supplier_drop_ship';
  };
  customer: {
    name: string;
    email: string;
    phone: string;
    street: string;
    city: string;
    state: string;
    country: string;
    note: string;
  };
  items: Array<{
    storeProductId: string;
    productId: string;
    name: string;
    image: string;
    category: string;
    variantId?: string;
    variantLabel?: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  amounts: {
    merchandise: number;
    delivery: number;
    total: number;
    serviceFee: number;
    serviceFeePercent: number;
    paymentFee: number;
    paymentFeePolicy?: 'platform' | 'partner';
    partnerPending: number;
    supplierAmount?: number;
    platformMargin?: number;
    resellerMargin?: number;
    currency: string;
  };
  payment: {
    provider: string;
    status: string;
    reference: string;
    paidAt: string | null;
    channel: string;
    currency: string;
    gatewayResponse: string;
  };
  status: string;
  escrow: {
    status: string;
    releaseAt: string | null;
    releasedAt: string | null;
  };
  deliveryMethod?: 'delivery' | 'pickup';
  shareChannel?: string;
  fulfilment: {
    courier: string;
    trackingNumber: string;
    trackingUrl: string;
    note: string;
  };
  paidAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoreOrdersEnvelope {
  success: boolean;
  message?: string;
  data: StoreOrderSummary[];
}

export interface StoreOrderEnvelope {
  success: boolean;
  message?: string;
  data: StoreOrderSummary;
}

export interface StoreEarnings {
  pending: number;
  released: number;
  paidOrders: number;
  pendingOrders: number;
  awaitingDelivery: number;
  counts: Record<string, number>;
  escrowHoldDays: number;
  currency: string;
}

export interface StoreReturn {
  id: string;
  status: 'requested' | 'approved' | 'rejected' | 'received' | 'refunded' | 'cancelled';
  reason: string;
  note: string;
  adminNote: string;
  requestedAt: string | null;
  decidedAt: string | null;
  receivedAt: string | null;
  refundedAt: string | null;
  refundReference: string;
  orderId: string;
  reference: string;
  orderNumber: string;
  customerEmail: string;
  items: Array<{ storeProductId: string; name: string; quantity: number }>;
}

export interface StoreReturnsEnvelope {
  success: boolean;
  data: StoreReturn[];
}

export interface StoreReturnEnvelope {
  success: boolean;
  message?: string;
  data: StoreReturn;
}

export interface StoreEarningsEnvelope {
  success: boolean;
  message?: string;
  data: StoreEarnings;
}

export interface StoreImageUploadEnvelope {
  success: boolean;
  message?: string;
  data: { url: string; kind: 'logo' | 'banner' };
}

export interface StoreCustomerLead {
  id: string;
  name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  country: string;
  note: string;
  consentToContact: boolean;
  status: 'New' | 'Contacted' | 'Qualified' | 'Converted' | 'Closed';
  partnerNotes: string;
  tags: string[];
  checkoutCount: number;
  paidOrders: number;
  refundedOrders: number;
  totalSpent: number;
  firstSeenAt: string | null;
  lastCheckoutAt: string | null;
  lastPaidAt: string | null;
  lastOutreachAt?: string | null;
  lastOutreachChannel?: string;
  outreachCount?: number;
  recoverySentAt?: string | null;
  recoveredAt?: string | null;
  communications?: Array<{
    channel: 'whatsapp' | 'email' | 'call' | 'note';
    outcome: 'connected' | 'no_answer' | 'interested' | 'ordered' | 'not_interested' | 'other';
    note: string;
    at: string | null;
  }>;
}

export interface StoreCustomerLeadsEnvelope {
  success: boolean;
  message?: string;
  data: StoreCustomerLead[];
  meta: {
    total: number;
    limit: number;
    skip: number;
    summary: {
      totalLeads: number;
      repeatCustomers: number;
      paidOrders: number;
      revenue: number;
      newThisMonth: number;
      segments?: {
        new: number;
        repeat: number;
        dormant: number;
        loyal: number;
      };
    };
    statusCounts: Record<string, number>;
  };
}

export interface StoreCustomerLeadEnvelope {
  success: boolean;
  message?: string;
  data: StoreCustomerLead;
}

export interface StoreAnalytics {
  days: number;
  store: { slug: string; name: string; status: string };
  visits: number;
  productViews: number;
  addToCart: number;
  paidOrders: number;
  grossSales: number;
  earnings: number;
  deliveryFees: number;
  conversion: number | null;
  repeatRate: number | null;
  repeatCustomers: number;
  customers: number;
  recoveredCustomers?: number;
  averageOrder: number;
  tasks: {
    pendingFulfilment: number;
    lowStock: number;
    abandonedCheckouts: number;
  };
  topProducts: Array<{
    id: string;
    name: string;
    image: string;
    units: number;
    revenue: number;
    views: number;
  }>;
  channels: Array<{
    channel: string;
    visits: number;
    orders: number;
    revenue: number;
  }>;
  currency: string;
}

export interface StoreAnalyticsEnvelope {
  success: boolean;
  data: StoreAnalytics;
}

export interface StoreReview {
  id: string;
  productId: string;
  productName: string;
  productImage: string;
  customerName: string;
  rating: number;
  title: string;
  body: string;
  media?: Array<{
    type: 'image' | 'video';
    url: string;
    thumbnailUrl: string;
    width?: number | null;
    height?: number | null;
    duration?: number | null;
  }>;
  partnerReply?: {
    body: string;
    repliedAt: string | null;
  } | null;
  status: 'approved' | 'hidden';
  createdAt: string | null;
}

export interface StoreReviewsEnvelope {
  success: boolean;
  data: StoreReview[];
}

export interface StoreReviewEnvelope {
  success: boolean;
  message?: string;
  data: StoreReview;
}

export interface StoreQuestion {
  id: string;
  productId: string;
  productName: string;
  productImage: string;
  customerName: string;
  customerEmail?: string;
  question: string;
  answer: string;
  status: 'pending' | 'answered' | 'hidden';
  createdAt: string | null;
  answeredAt: string | null;
}

export interface StoreQuestionsEnvelope {
  success: boolean;
  data: StoreQuestion[];
}

export interface StoreQuestionEnvelope {
  success: boolean;
  message?: string;
  data: StoreQuestion;
}

export interface StoreMediaUploadEnvelope {
  success: boolean;
  message?: string;
  data: {
    type: 'image' | 'video';
    url: string;
    thumbnailUrl: string;
    width: number | null;
    height: number | null;
    duration: number | null;
  };
}
