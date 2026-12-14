import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpHeaders, HttpParams } from '@angular/common/http';
import { ApiClient } from '@marketspase/shared/core/http/api-client.service';
import { environment } from '../../environments/environment';
import {
  StoreDetailEnvelope,
  StoreListEnvelope,
  StoreOrderCreateEnvelope,
  StoreOrderEnvelope,
  StoreOrderVerifyEnvelope,
  StoreCustomerAccessEnvelope,
  StoreCustomerOrdersEnvelope,
  StoreProductEnvelope,
  StoreProductMedia,
  StoreProductPublic,
  StoreProductReviewsEnvelope,
  StoreProductQuestionsEnvelope,
  StoreQuestionEnvelope,
  StoreProductSearchEnvelope,
  StoreCategoriesEnvelope,
  StoreProductShareEnvelope,
  StoreReviewEnvelope,
  StoreReturnEnvelope,  PublicLeadPageEnvelope,
  PublicLeadSubmitEnvelope,
} from './store.models';

@Injectable({ providedIn: 'root' })
export class StoreService {
  private readonly api = inject(ApiClient);

  listStores(
    query = '',
    params: { cursor?: string | null; limit?: number; state?: string; city?: string } = {},
  ): Observable<StoreListEnvelope> {
    const search = new URLSearchParams();
    const q = query.trim();
    if (q) search.set('q', q);
    if (params.cursor) search.set('cursor', params.cursor);
    if (params.limit) search.set('limit', String(params.limit));
    if (params.state?.trim()) search.set('state', params.state.trim());
    if (params.city?.trim()) search.set('city', params.city.trim());
    const suffix = search.toString() ? `?${search.toString()}` : '';
    return this.api.get<StoreListEnvelope>(`v1/stores${suffix}`);
  }

  getStore(slug: string): Observable<StoreDetailEnvelope> {
    return this.api.get<StoreDetailEnvelope>(`v1/stores/${encodeURIComponent(slug)}`);
  }

  searchProducts(params: {
    q?: string;
    category?: string;
    state?: string;
    city?: string;
    minPrice?: number | null;
    maxPrice?: number | null;
    minRating?: number | null;
    sort?: 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'rating';
    cursor?: string | null;
    limit?: number;
  } = {}): Observable<StoreProductSearchEnvelope> {
    const search = new URLSearchParams();
    if (params.q?.trim()) search.set('q', params.q.trim());
    if (params.category?.trim()) search.set('category', params.category.trim());
    if (params.state?.trim()) search.set('state', params.state.trim());
    if (params.city?.trim()) search.set('city', params.city.trim());
    if (params.minPrice !== null && params.minPrice !== undefined) search.set('minPrice', String(params.minPrice));
    if (params.maxPrice !== null && params.maxPrice !== undefined) search.set('maxPrice', String(params.maxPrice));
    if (params.minRating !== null && params.minRating !== undefined && params.minRating > 0) search.set('minRating', String(params.minRating));
    if (params.sort) search.set('sort', params.sort);
    if (params.cursor) search.set('cursor', params.cursor);
    if (params.limit) search.set('limit', String(params.limit));
    const suffix = search.toString() ? `?${search.toString()}` : '';
    return this.api.get<StoreProductSearchEnvelope>(`v1/stores/products/search${suffix}`);
  }

  trackEvent(event: {
    type: 'store_view' | 'product_view' | 'add_to_cart' | 'checkout_started' | 'share_click' | 'whatsapp_click';
    slug: string;
    productId?: string | null;
    sessionKey: string;
    channel?: string;
    referrer?: string;
    path?: string;
  }): Observable<{ success: boolean; data: { recorded: boolean } }> {
    return this.api.post<{ success: boolean; data: { recorded: boolean } }>(
      'v1/stores/analytics/events',
      event,
    );
  }

  getProductReviews(slug: string, productId: string): Observable<StoreProductReviewsEnvelope> {
    return this.api.get<StoreProductReviewsEnvelope>(
      `v1/stores/${encodeURIComponent(slug)}/products/${productId}/reviews`,
    );
  }

  getProductQuestions(slug: string, productId: string): Observable<StoreProductQuestionsEnvelope> {
    return this.api.get<StoreProductQuestionsEnvelope>(
      `v1/stores/${encodeURIComponent(slug)}/products/${productId}/questions`,
    );
  }

  askProductQuestion(
    slug: string,
    productId: string,
    body: { customerName: string; customerEmail?: string; question: string },
  ): Observable<StoreQuestionEnvelope> {
    return this.api.post<StoreQuestionEnvelope>(
      `v1/stores/${encodeURIComponent(slug)}/products/${productId}/questions`,
      body,
    );
  }

  productCategories(): Observable<StoreCategoriesEnvelope> {
    return this.api.get<StoreCategoriesEnvelope>('v1/stores/products/categories');
  }

  submitReview(
    reference: string,
    token: string,
    body: {
      storeProductId: string;
      rating: number;
      title?: string;
      body?: string;
      media?: Array<{
        type: 'image' | 'video';
        url: string;
        thumbnailUrl?: string;
        width?: number | null;
        height?: number | null;
        duration?: number | null;
      }>;
    },
  ): Observable<StoreReviewEnvelope> {
    return this.api.post<StoreReviewEnvelope>(
      `v1/stores/orders/${encodeURIComponent(reference)}/reviews`,
      body,
      new HttpHeaders({ 'x-order-token': token }),
    );
  }

  uploadReviewMedia(
    reference: string,
    token: string,
    file: File,
  ): Observable<{ success: boolean; data: { type: 'image' | 'video'; url: string; thumbnailUrl: string; width: number | null; height: number | null; duration: number | null } }> {
    const form = new FormData();
    form.append('file', file);
    return this.api.upload(
      `v1/stores/orders/${encodeURIComponent(reference)}/review-media`,
      form,
    );
  }

  resolveStore(handle: string): Observable<{ success: boolean; data: { slug: string; canonical: boolean } }> {
    return this.api.get<{ success: boolean; data: { slug: string; canonical: boolean } }>(
      `v1/stores/resolve/${encodeURIComponent(handle)}`,
    );
  }

  getProduct(slug: string, productId: string): Observable<StoreProductEnvelope> {
    return this.api.get<StoreProductEnvelope>(
      `v1/stores/${encodeURIComponent(slug)}/products/${productId}`,
    );
  }

  getProductShare(slug: string, productId: string): Observable<StoreProductShareEnvelope> {
    return this.api.get<StoreProductShareEnvelope>(
      `v1/stores/${encodeURIComponent(slug)}/products/${productId}/share`,
    );
  }

  createOrder(
    slug: string,
    body: {
      items: Array<{ storeProductId: string; quantity: number }>;
      deliveryMethod?: 'delivery' | 'pickup';
      shareChannel?: string;
      customer: {
        name: string;
        email: string;
        phone: string;
        street: string;
        city: string;
        state: string;
        country?: string;
        note?: string;
      };
    },
    idempotencyKey: string,
  ): Observable<StoreOrderCreateEnvelope> {
    return this.api.post<StoreOrderCreateEnvelope>(
      `v1/stores/${encodeURIComponent(slug)}/orders`,
      body,
      new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
    );
  }

  getOrder(reference: string, token: string): Observable<StoreOrderEnvelope> {
    const params = new HttpParams().set('token', token);
    return this.api.get<StoreOrderEnvelope>(
      `v1/stores/orders/${encodeURIComponent(reference)}`,
      params,
    );
  }

  verifyOrder(reference: string, token: string): Observable<StoreOrderVerifyEnvelope> {
    const params = new HttpParams().set('token', token);
    return this.api.post<StoreOrderVerifyEnvelope>(
      `v1/stores/orders/${encodeURIComponent(reference)}/verify`,
      {},
      new HttpHeaders({ 'x-order-token': token }),
    );
  }

  markOrderReceived(reference: string, token: string): Observable<StoreOrderEnvelope> {
    return this.api.post<StoreOrderEnvelope>(
      `v1/stores/orders/${encodeURIComponent(reference)}/received`,
      {},
      new HttpHeaders({ 'x-order-token': token }),
    );
  }

  requestCustomerOrders(email: string): Observable<StoreCustomerAccessEnvelope> {
    return this.api.post<StoreCustomerAccessEnvelope>('v1/stores/customer/access', { email });
  }

  customerOrders(token: string): Observable<StoreCustomerOrdersEnvelope> {
    const params = new HttpParams().set('token', token);
    return this.api.get<StoreCustomerOrdersEnvelope>('v1/stores/customer/orders', params);
  }

  requestReturn(
    reference: string,
    token: string,
    body: { reason: string; note?: string },
  ): Observable<StoreReturnEnvelope> {
    return this.api.post<StoreReturnEnvelope>(
      `v1/stores/orders/${encodeURIComponent(reference)}/returns`,
      body,
      new HttpHeaders({ 'x-order-token': token }),
    );
  }

  publicLeadPage(username: string): Observable<PublicLeadPageEnvelope> {
    return this.api.get<PublicLeadPageEnvelope>(
      `v1/public/pages/${encodeURIComponent(username)}`,
    );
  }

  submitPublicLead(
    username: string,
    body: {
      name: string;
      surname?: string;
      phone: string;
      email?: string;
      state?: string;
      message?: string;
    },
  ): Observable<PublicLeadSubmitEnvelope> {
    return this.api.post<PublicLeadSubmitEnvelope>(
      `v1/public/pages/${encodeURIComponent(username)}/leads`,
      body,
    );
  }
}

const ORDER_TOKEN_KEY = 'ms_order_tokens_v1';

const readOrderTokens = (): Record<string, string> => {
  if (typeof localStorage === 'undefined') return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(ORDER_TOKEN_KEY) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed ?? {}).filter(([, value]) => typeof value === 'string' && value),
    ) as Record<string, string>;
  } catch {
    return {};
  }
};

export const saveOrderToken = (reference: string, token: string): void => {
  if (!reference || !token || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(ORDER_TOKEN_KEY, JSON.stringify({ ...readOrderTokens(), [reference]: token }));
  } catch { /* private mode */ }
};

export const getOrderToken = (reference: string): string => {
  if (!reference) return '';
  return readOrderTokens()[reference] ?? '';
};

export const storeAssetUrl = (value: string): string => {
  const url = String(value ?? '').trim();
  if (!url) return '';
  if (/^(https?:)?\/\//i.test(url) || url.startsWith('/')) return url;
  return url;
};

export const storeProductImage = (image: string): string => {
  const value = String(image ?? '').trim();
  if (!value) return '';
  if (/^(https?:)?\/\//i.test(value) || value.startsWith('/')) return value;
  const base = String(environment.productImageBaseUrl ?? '').replace(/\/+$/, '');
  if (/\.(png|jpe?g|webp|gif|avif)$/i.test(value)) return `${base}/${value}`;
  return `${base}/${value}.PNG`;
};

/** Mixed image/video gallery for a store product, with legacy image fallback. */
export const storeProductMedia = (product: StoreProductPublic | null | undefined): StoreProductMedia[] => {
  if (!product) return [];
  const media = (product.media ?? [])
    .filter((item) => item && item.url)
    .map((item) => ({
      type: item.type === 'video' ? 'video' as const : 'image' as const,
      url: item.url,
      thumbnailUrl: item.thumbnailUrl || (item.type === 'video' ? '' : item.url),
      width: item.width ?? null,
      height: item.height ?? null,
      duration: item.duration ?? null,
      order: item.order ?? 0,
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  if (media.length > 0) return media;
  const urls = [product.image, ...(product.images ?? [])]
    .map(storeProductImage)
    .filter(Boolean);
  return [...new Set(urls)].slice(0, 5).map((url, index) => ({
    type: 'image' as const,
    url,
    thumbnailUrl: url,
    width: null,
    height: null,
    duration: null,
    order: index,
  }));
};

export const storeProductCover = (product: StoreProductPublic | null | undefined): string => {
  if (!product) return '';
  const first = storeProductMedia(product)[0];
  if (!first) return '';
  if (first.type === 'video') return first.thumbnailUrl || product.image || '';
  return first.url;
};

export const storeProductHasVideo = (product: StoreProductPublic | null | undefined): boolean => (
  storeProductMedia(product).some((item) => item.type === 'video')
);

export const storeError = (error: unknown): string => {
  const value = error as { error?: { message?: unknown }; message?: unknown };
  const nested = value?.error?.message;
  if (typeof nested === 'string' && nested.trim()) return nested;
  if (typeof value?.message === 'string' && value.message.trim()) return value.message;
  return 'Something went wrong. Please try again.';
};
