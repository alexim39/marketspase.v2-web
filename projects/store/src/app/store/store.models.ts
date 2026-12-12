export interface StoreMarketing {
  username: string;
  name: string;
  heroBadge: string;
  headline: string;
  subHeadline: string;
  businessTagline: string;
  jobTitle: string;
  bio: string;
  aboutStory: string;
  achievements: string;
  locationDisplay: string;
  opportunityPoints: string[];
  inviteNote: string;
  testimonial: string;
  videoTestimonialUrl: string;
  whatsappCtaText: string;
  whatsappChatLink: string;
  displayPhone: string;
  displayEmail: string;
}

export interface StorePublic {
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
  returnPolicy: string;
  location?: {
    country?: string;
    state?: string;
    city?: string;
    area?: string;
  } | null;
  status: string;
  productCount: number;
  categories: string[];
  marketing?: StoreMarketing | null;
}

export interface StoreProductMedia {
  type: 'image' | 'video';
  url: string;
  thumbnailUrl?: string;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  order?: number;
}

export interface StoreProductPublic {
  id: string;
  productId: string;
  name: string;
  image: string;
  images: string[];
  media?: StoreProductMedia[];
  category: string;
  shortDesc: string;
  description?: string;
  retailPrice: number;
  stock: number;
  soldCount: number;
  status: string;
  supplier?: {
    id: string | null;
    name?: string;
    type: 'platform' | 'partner';
    fulfilmentMode: 'platform' | 'supplier_drop_ship' | 'store';
  };
  fulfilmentMode?: 'store' | 'supplier_drop_ship';
}

export interface StoreDetail {
  store: StorePublic;
  products: StoreProductPublic[];
}

export interface StoreProductDetail {
  store: StorePublic;
  product: StoreProductPublic;
}

export interface StoreProductShare {
  title: string;
  description: string;
  caption: string;
  price: number;
  priceLabel: string;
  currency: string;
  image: string;
  storeName: string;
  storeSlug: string;
  productId: string;
  productUrl: string;
  shareUrl: string;
}

export interface StoreProductShareEnvelope {
  success: boolean;
  data: StoreProductShare;
}

export interface StoreListEnvelope {
  success: boolean;
  data: StorePublic[];
  meta?: {
    count?: number;
    limit?: number;
    hasMore?: boolean;
    nextCursor?: string | null;
    next_action?: string | null;
  };
}

export interface StoreDetailEnvelope {
  success: boolean;
  data: StoreDetail;
}

export interface StoreProductEnvelope {
  success: boolean;
  data: StoreProductDetail;
}

export interface StoreOrderItem {
  storeProductId: string;
  productId: string;
  name: string;
  image: string;
  category: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface StoreReturnRequest {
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
}

export interface StoreOrder {
  id: string;
  reference: string;
  orderNumber: string;
  store: {
    id: string;
    slug: string;
    name: string;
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
  items: StoreOrderItem[];
  amounts: {
    merchandise: number;
    delivery: number;
    total: number;
    serviceFee: number;
    serviceFeePercent: number;
    paymentFee: number;
    paymentFeePolicy?: 'platform' | 'partner';
    partnerPending: number;
    currency: string;
  };
  payment: {
    provider: string;
    status: string;
    reference: string;
    authorizationUrl: string;
    paidAt: string | null;
    channel: string;
    currency: string;
    gatewayResponse: string;
  };
  status: string;
  stockReserved: boolean;
  stockReleased: boolean;
  expiresAt: string | null;
  paidAt: string | null;
  processingAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  refundReference: string;
  refundReason: string;
  settledAt: string | null;
  escrow: {
    status: string;
    releaseAt: string | null;
    releasedAt: string | null;
  };
  fulfilment: {
    courier: string;
    trackingNumber: string;
    trackingUrl: string;
    note: string;
  };
  events: Array<{ type: string; at: string; note: string }>;
  returnRequest?: StoreReturnRequest | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoreOrderCreateEnvelope {
  success: boolean;
  message?: string;
  data: {
    order: StoreOrder;
    orderToken: string;
    trackingUrl: string;
    checkoutUrl: string;
  };
}

export interface StoreOrderEnvelope {
  success: boolean;
  message?: string;
  data: StoreOrder;
}

export interface StoreOrderVerifyEnvelope {
  success: boolean;
  message?: string;
  data: {
    order: StoreOrder;
    status: string;
    deduped?: boolean;
  };
}

export interface StoreReturnEnvelope {
  success: boolean;
  message?: string;
  data: StoreReturnRequest;
}

export interface PublicLeadPage {
  username: string;
  name: string;
  profileImage: string;
  landing: Record<string, string | string[]>;
  store: { slug: string; name: string; tagline: string; logo: string } | null;
}

export interface PublicLeadPageEnvelope {
  success: boolean;
  message?: string;
  data: PublicLeadPage;
}

export interface PublicLeadSubmitEnvelope {
  success: boolean;
  message?: string;
  data: { id?: string; already?: boolean };
}
