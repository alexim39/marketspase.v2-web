import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../_common/services/api.service';

export interface OrderRow {
  _id: string;
  partner: string;
  orderNumber?: string;
  products: Array<{
    product: { _id: string; name: string; price: number } | null;
    quantity: number;
    price?: number;
    retailPrice?: number;
    cogs?: number;
    shippingCost?: number;
    saleMode?: 'personal' | 'resale' | 'mixed';
    commissionable?: boolean;
  }>;
  totalCost: number;
  grossMargin?: number;
  commissionableMargin?: number;
  commissionPlan?: 'legacy' | 'growth';
  saleMode?: 'personal' | 'resale' | 'mixed';
  paymentMethod?: string;
  paymentReference?: string;
  fulfilledAt?: string | null;
  cancelledAt?: string | null;
  decidedAt?: string | null;
  storeReceivedAt?: string | null;
  shipping?: {
    fullName?: string;
    phone?: string;
    street?: string;
    city?: string;
    state?: string;
    country?: string;
    notes?: string;
  } | null;
  orderStatus: string;
  createdAt: string;
  supplierType?: 'platform' | 'partner';
  supplierAmount?: number;
  escrow?: {
    status?: 'none' | 'held' | 'released' | 'refunded';
    amount?: number;
    releaseAt?: string | null;
    releasedAt?: string | null;
    refundedAt?: string | null;
    note?: string;
  } | null;
  owner: { username: string; name: string; phone: string | null } | null;
}

/** Admin product orders → legacy `/products/orders/*` (role-gated server-side). */
@Injectable({ providedIn: 'root' })
export class AdminOrderService {
  constructor(private apiService: ApiService) {}

  queue(status = 'Pending', skip = 0, limit = 50): Observable<{ data: OrderRow[]; meta: { total: number } }> {
    return this.apiService.get<any>(
      `products/orders?status=${encodeURIComponent(status)}&skip=${skip}&limit=${limit}`,
      undefined, undefined, true,
    );
  }

  decide(id: string, status: 'Fulfilled' | 'Cancelled'): Observable<any> {
    return this.apiService.patch<any>(`products/orders/${id}`, { status }, undefined, true);
  }
}
