import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client.service';
import {
  MyStoreEnvelope,
  StoreEarningsEnvelope,
  StoreCustomerLeadEnvelope,
  StoreCustomerLeadsEnvelope,
  StoreImageUploadEnvelope,
  StoreOrderEnvelope,
  StoreOrdersEnvelope,
  StoreProductEnvelope,
  StoreProductsEnvelope,
  StoreProductImportEnvelope,
  StoreProfileEnvelope,
  StoreReceiptConfirmEnvelope,
  StoreReceiptsEnvelope,
  StoreReturnEnvelope,
  StoreReturnsEnvelope,
  StoreAnalyticsEnvelope,
  StoreReviewsEnvelope,
  StoreReviewEnvelope,
  StoreQuestionsEnvelope,
  StoreQuestionEnvelope,
  StoreMediaUploadEnvelope,
} from './store.models';

/** Partner storefront management — authenticated platform endpoints. */
@Injectable({ providedIn: 'root' })
export class StoreService {
  private readonly api = inject(ApiClient);

  myStore(): Observable<MyStoreEnvelope> {
    return this.api.get<MyStoreEnvelope>('v1/stores/me');
  }

  updateStore(body: Record<string, unknown>): Observable<StoreProfileEnvelope> {
    return this.api.patch<StoreProfileEnvelope>('v1/stores/me', body);
  }

  /** Upload a store logo or banner; returns the hosted URL to save on the store. */
  uploadImage(file: File, kind: 'logo' | 'banner'): Observable<StoreImageUploadEnvelope> {
    const form = new FormData();
    form.append('kind', kind);
    form.append('image', file);
    return this.api.upload<StoreImageUploadEnvelope>('v1/stores/me/images', form);
  }

  uploadMedia(file: File): Observable<StoreMediaUploadEnvelope> {
    const form = new FormData();
    form.append('file', file);
    return this.api.upload<StoreMediaUploadEnvelope>('v1/stores/me/media', form);
  }

  myProducts(): Observable<StoreProductsEnvelope> {
    return this.api.get<StoreProductsEnvelope>('v1/stores/me/products');
  }

  exportProducts(): Observable<Blob> {
    return this.api.download('v1/stores/me/products/export');
  }

  importProducts(file: File): Observable<StoreProductImportEnvelope> {
    const form = new FormData();
    form.append('file', file);
    return this.api.upload<StoreProductImportEnvelope>('v1/stores/me/products/import', form);
  }

  updateProduct(id: string, body: Record<string, unknown>): Observable<StoreProductEnvelope> {
    return this.api.patch<StoreProductEnvelope>(`v1/stores/me/products/${id}`, body);
  }

  deleteProduct(id: string): Observable<{ success: boolean; message: string; data: { id: string } }> {
    return this.api.delete<{ success: boolean; message: string; data: { id: string } }>(
      `v1/stores/me/products/${id}`,
    );
  }

  /** Add an approved partner-supplied product to this partner's store. */
  createPartnerListing(body: { productId: string; retailPrice: number; stock?: number }): Observable<StoreProductEnvelope> {
    return this.api.post<StoreProductEnvelope>('v1/stores/me/listings', body);
  }

  supplierOrders(status = ''): Observable<StoreOrdersEnvelope> {
    const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.api.get<StoreOrdersEnvelope>(`v1/stores/supplier/orders${suffix}`);
  }

  updateSupplierOrder(orderId: string, body: Record<string, unknown>): Observable<StoreOrderEnvelope> {
    return this.api.patch<StoreOrderEnvelope>(`v1/stores/supplier/orders/${orderId}`, body);
  }

  receipts(): Observable<StoreReceiptsEnvelope> {
    return this.api.get<StoreReceiptsEnvelope>('v1/stores/me/receipts');
  }

  confirmReceipt(orderId: string): Observable<StoreReceiptConfirmEnvelope> {
    return this.api.post<StoreReceiptConfirmEnvelope>(`v1/stores/me/receipts/${orderId}/confirm`, {});
  }

  orders(status?: string): Observable<StoreOrdersEnvelope> {
    const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.api.get<StoreOrdersEnvelope>(`v1/stores/me/orders${suffix}`);
  }

  earnings(): Observable<StoreEarningsEnvelope> {
    return this.api.get<StoreEarningsEnvelope>('v1/stores/me/earnings');
  }

  analytics(days = 30): Observable<StoreAnalyticsEnvelope> {
    return this.api.get<StoreAnalyticsEnvelope>(`v1/stores/me/analytics?days=${days}`);
  }

  statement(from: string, to: string): Observable<Blob> {
    const params = new URLSearchParams({ from, to });
    return this.api.download(`v1/stores/me/statement?${params.toString()}`);
  }

  reviews(): Observable<StoreReviewsEnvelope> {
    return this.api.get<StoreReviewsEnvelope>('v1/stores/me/reviews');
  }

  replyToReview(reviewId: string, body: string): Observable<StoreReviewEnvelope> {
    return this.api.patch<StoreReviewEnvelope>(`v1/stores/me/reviews/${reviewId}/reply`, { body });
  }

  questions(): Observable<StoreQuestionsEnvelope> {
    return this.api.get<StoreQuestionsEnvelope>('v1/stores/me/questions');
  }

  updateQuestion(
    questionId: string,
    body: { answer?: string; status?: 'pending' | 'answered' | 'hidden' },
  ): Observable<StoreQuestionEnvelope> {
    return this.api.patch<StoreQuestionEnvelope>(`v1/stores/me/questions/${questionId}`, body);
  }

  updateOrder(orderId: string, body: Record<string, unknown>): Observable<StoreOrderEnvelope> {
    return this.api.patch<StoreOrderEnvelope>(`v1/stores/me/orders/${orderId}`, body);
  }

  returns(status?: string): Observable<StoreReturnsEnvelope> {
    const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.api.get<StoreReturnsEnvelope>(`v1/stores/me/returns${suffix}`);
  }

  updateReturn(
    returnId: string,
    action: 'approve' | 'reject' | 'receive',
    note = '',
  ): Observable<StoreReturnEnvelope> {
    return this.api.patch<StoreReturnEnvelope>(`v1/stores/me/returns/${returnId}`, { action, note });
  }

  customerLeads(query: { q?: string; status?: string; segment?: string; limit?: number; skip?: number } = {}): Observable<StoreCustomerLeadsEnvelope> {
    const params = new URLSearchParams();
    if (query.q) params.set('q', query.q);
    if (query.status) params.set('status', query.status);
    if (query.segment && query.segment !== 'all') params.set('segment', query.segment);
    if (query.limit) params.set('limit', String(query.limit));
    if (query.skip) params.set('skip', String(query.skip));
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return this.api.get<StoreCustomerLeadsEnvelope>(`v1/stores/me/customer-leads${suffix}`);
  }

  updateCustomerLead(id: string, body: Record<string, unknown>): Observable<StoreCustomerLeadEnvelope> {
    return this.api.patch<StoreCustomerLeadEnvelope>(`v1/stores/me/customer-leads/${id}`, body);
  }

  recordCustomerOutreach(id: string, channel: 'whatsapp' | 'email' | 'call'): Observable<StoreCustomerLeadEnvelope> {
    return this.api.post<StoreCustomerLeadEnvelope>(`v1/stores/me/customer-leads/${id}/outreach`, { channel });
  }

  recordCustomerCommunication(
    id: string,
    body: {
      channel: 'whatsapp' | 'email' | 'call' | 'note';
      outcome: 'connected' | 'no_answer' | 'interested' | 'ordered' | 'not_interested' | 'other';
      note?: string;
    },
  ): Observable<StoreCustomerLeadEnvelope> {
    return this.api.post<StoreCustomerLeadEnvelope>(
      `v1/stores/me/customer-leads/${id}/communications`,
      body,
    );
  }
}
