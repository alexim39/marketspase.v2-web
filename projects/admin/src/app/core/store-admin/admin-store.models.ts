export interface AdminStoreSummary {
  id: string;
  slug: string;
  name: string;
  tagline?: string;
  logo: string;
  banner: string;
  status: 'draft' | 'published' | 'suspended';
  deliveryFee: number;
  paused?: boolean;
  pauseNote?: string;
  suspensionReason?: string;
  suspendedAt?: string | null;
  productCount: number;
  publishedCount: number;
  stockUnits: number;
  lowStockCount?: number;
  orderCount: number;
  paidOrders: number;
  paidRevenue?: number;
  lastOrderAt?: string | null;
  partner?: {
    id: string;
    username: string;
    name: string;
    email: string;
    phone: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminStoreListing {
  id: string;
  productId: string;
  name: string;
  image: string;
  category: string;
  retailPrice: number;
  stock: number;
  soldCount: number;
  status: string;
}

export interface AdminStoreOrder {
  id: string;
  reference: string;
  orderNumber: string;
  store: { id: string; slug: string; name: string };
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
    partnerPending: number;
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
  refundedAt?: string | null;
  refundReference?: string;
  refundReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStoreDetail {
  store: AdminStoreSummary;
  listings: AdminStoreListing[];
  orders: AdminStoreOrder[];
}

export interface AdminStoreListEnvelope {
  success: boolean;
  message?: string;
  data: AdminStoreSummary[];
  total?: number;
}

export interface AdminStoreDetailEnvelope {
  success: boolean;
  message?: string;
  data: AdminStoreDetail;
}

export interface AdminStoreOrdersEnvelope {
  success: boolean;
  message?: string;
  data: AdminStoreOrder[];
  total?: number;
}

export interface AdminStoreOrderEnvelope {
  success: boolean;
  message?: string;
  data: AdminStoreOrder;
}

export interface AdminSettlements {
  heldAmount: number;
  releasedAmount: number;
  serviceFees: number;
  paymentFees: number;
  heldOrders: number;
  releasedOrders: number;
  deliveredAwaitingRelease: number;
  currency: string;
  escrowHoldDays: number;
}

export interface AdminSettlementsEnvelope {
  success: boolean;
  message?: string;
  data: AdminSettlements;
}

export interface AdminStoreSettings {
  serviceFeePercent: number;
  escrowHoldDays: number;
  autoDeliverDays: number;
  returnWindowDays: number;
  currency: string;
}

export interface AdminStoreSettingsEnvelope {
  success: boolean;
  message?: string;
  data: AdminStoreSettings;
}

export interface AdminStoreReturn {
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
  partnerId: string;
  customerEmail: string;
  items: Array<{ storeProductId: string; name: string; quantity: number }>;
}

export interface AdminStoreReturnsEnvelope {
  success: boolean;
  data: AdminStoreReturn[];
}

export interface AdminStoreReturnEnvelope {
  success: boolean;
  message?: string;
  data: AdminStoreReturn;
}

export interface AdminStoreReview {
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
  storeId: string;
  partnerId: string;
  orderId: string;
  hiddenReason: string;
  moderatedAt: string | null;
}

export interface AdminStoreReviewsEnvelope {
  success: boolean;
  data: AdminStoreReview[];
}

export interface AdminStoreReviewEnvelope {
  success: boolean;
  message?: string;
  data: AdminStoreReview;
}
