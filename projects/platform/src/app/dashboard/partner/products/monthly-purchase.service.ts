import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../_common/services/api.service';

export interface ProductMedia {
  type: 'image' | 'video';
  url: string;
  thumbnailUrl?: string;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  order?: number;
}

export interface ProductInterface {
    img: string;
    name: string;
    price: number;
    desc?: string;
    _id: string;
    quantity?: number;
    description?: string;
    sku?: string;
    category?: string;
    shortDesc?: string;
    gallery?: string[];
    media?: ProductMedia[];
    benefits?: string[];
    howToUse?: string;
    deliveryNote?: string;
    stock?: number | null;
    status?: 'draft' | 'active' | 'inactive' | 'archived';
    featured?: boolean;
    sortOrder?: number;
    cogs?: number;
    shippingCost?: number;
    partnerPrice?: number;
    retailPrice?: number;
    commissionable?: boolean;
    pricingMode?: 'resale' | 'direct' | 'both';
    resaleEnabled?: boolean;
    saleMode?: 'personal' | 'resale';
    supplier?: {
        id: string | null;
        name: string;
        type: 'platform' | 'partner';
        fulfilmentMode: 'platform' | 'supplier_drop_ship' | 'store';
    };
    location?: {
        country?: string;
        state?: string;
        city?: string;
        area?: string;
    } | null;
    deliveryStates?: string[];
    approvalStatus?: 'draft' | 'pending' | 'approved' | 'rejected' | 'suspended';
    supplierNetPrice?: number;
    platformMargin?: number;
    supplierPricing?: Record<string, unknown> | null;
    suggestedRetailPrice?: number;
    rejectionReason?: string;
    stats?: PartnerProductStats;
}

export interface PartnerProductStats {
    unitsSold: number;
    grossSales: number;
    supplierEarnings: number;
    escrowHeld: number;
    pendingOrders: number;
    fulfilledOrders: number;
    lastSaleAt: string | null;
}

export interface PartnerProductManagementEnvelope {
    message: string;
    success?: boolean;
    data: {
        summary: {
            products: number;
            active: number;
            pendingApproval: number;
            totalStock: number;
            unitsSold: number;
            grossSales: number;
            supplierEarnings: number;
            escrowHeld: number;
        };
        products: ProductInterface[];
        recentOrders: Array<Record<string, unknown>>;
    };
}
  
export interface ProductObjectInterface {
  message: string;
  data: Array<ProductInterface>;
  success?: boolean;
  meta?: {
    q?: string | null;
    count?: number;
    total?: number;
    limit?: number;
    skip?: number;
    hasMore?: boolean;
    next_action?: string | null;
  };
}

export interface ResaleProductInterface extends ProductInterface {
  partnerPrice: number;
  retailPrice: number;
  price: number;
}

export interface ResaleProductObjectInterface {
  message: string;
  data: Array<ResaleProductInterface>;
  success?: boolean;
}

export interface ProductItemObjectInterface {

  message: string;
  data: ProductInterface;
  success?: boolean;
}

export interface PartnerProductsEnvelope {
  message: string;
  data: ProductInterface[];
  success?: boolean;
}

export interface SupplierOrdersEnvelope {
  message: string;
  data: Array<Record<string, unknown>>;
  meta?: { total: number; limit: number; skip: number };
  success?: boolean;
}

export interface PartnerProductPayload {
  name?: string;
  sku?: string;
  category?: string;
  shortDesc?: string;
  desc?: string;
  benefits?: string[];
  howToUse?: string;
  deliveryNote?: string;
  stock?: number;
  supplierNetPrice?: number;
  retailPrice?: number;
  platformMarginRate?: number;
  location?: {
    country?: string;
    state?: string;
    city?: string;
    area?: string;
    lat?: number | null;
    lng?: number | null;
  };
  deliveryStates?: string[];
  media?: Array<Record<string, unknown>>;
}
  

@Injectable()
export class ProductService {
  constructor(private apiService: ApiService) {}

  // get all products
  getAllProducts(params: { limit?: number; skip?: number; q?: string; state?: string; city?: string; area?: string } = {}): Observable<ProductObjectInterface> {
    const query = new URLSearchParams({
      limit: String(params.limit ?? 60),
      skip: String(params.skip ?? 0),
    });
    if (params.q?.trim()) query.set('q', params.q.trim());
    if (params.state?.trim()) query.set('state', params.state.trim());
    if (params.city?.trim()) query.set('city', params.city.trim());
    if (params.area?.trim()) query.set('area', params.area.trim());
    return this.apiService.get<ProductObjectInterface>(`products/getAll?${query.toString()}`, undefined, undefined, true);
  }

  // get one product for the full product page
  getProduct(id: string): Observable<ProductItemObjectInterface> {
    return this.apiService.get<ProductItemObjectInterface>(`products/${id}`, undefined, undefined, true);
  }

  // partner-only resale catalog with partner and suggested retail prices
  getResaleProducts(params: { state?: string; city?: string; area?: string } = {}): Observable<ResaleProductObjectInterface> {
    const query = new URLSearchParams();
    if (params.state?.trim()) query.set('state', params.state.trim());
    if (params.city?.trim()) query.set('city', params.city.trim());
    if (params.area?.trim()) query.set('area', params.area.trim());
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return this.apiService.get<ResaleProductObjectInterface>(
      `products/resale/catalog${suffix}`,
      undefined,
      undefined,
      true,
    );
  }

  checkout(formObject: any): Observable<any> {
    return this.apiService.post<ProductInterface[]>(`products/cart`, formObject, undefined, true);
  }

  // Supplier workspace: own products, submission and media.
  getMyPartnerProducts(): Observable<PartnerProductsEnvelope> {
    return this.apiService.get<PartnerProductsEnvelope>('products/partner/mine', undefined, undefined, true);
  }

  getPartnerProductManagement(): Observable<PartnerProductManagementEnvelope> {
    return this.apiService.get<PartnerProductManagementEnvelope>('products/partner/manage', undefined, undefined, true);
  }

  createPartnerProduct(payload: PartnerProductPayload): Observable<ProductItemObjectInterface> {
    return this.apiService.post<ProductItemObjectInterface>('products/partner', payload, undefined, true);
  }

  updatePartnerProduct(id: string, payload: PartnerProductPayload): Observable<ProductItemObjectInterface> {
    return this.apiService.patch<ProductItemObjectInterface>(`products/partner/${id}`, payload, undefined, true);
  }

  deletePartnerProduct(id: string): Observable<{ message: string; success: boolean }> {
    return this.apiService.delete<{ message: string; success: boolean }>(
      `products/partner/${id}`,
      undefined,
      undefined,
      true,
    );
  }

  submitPartnerProduct(id: string): Observable<ProductItemObjectInterface> {
    return this.apiService.post<ProductItemObjectInterface>(`products/partner/${id}/submit`, {}, undefined, true);
  }

  uploadPartnerMedia(id: string, file: File): Observable<{ data: Record<string, unknown> }> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.apiService.upload<{ data: Record<string, unknown> }>(`products/partner/${id}/media`, form);
  }

  removePartnerMedia(id: string, mediaId: string): Observable<{ data: { id: string } }> {
    return this.apiService.delete<{ data: { id: string } }>(`products/partner/${id}/media/${mediaId}`);
  }

  supplierOrders(status = 'Pending'): Observable<SupplierOrdersEnvelope> {
    return this.apiService.get<SupplierOrdersEnvelope>(
      `products/supplier/orders?status=${encodeURIComponent(status)}`,
      undefined,
      undefined,
      true,
    );
  }

  fulfilSupplierOrder(id: string, body: Record<string, unknown>): Observable<{ data: Record<string, unknown> }> {
    return this.apiService.post<{ data: Record<string, unknown> }>(
      `products/supplier/orders/${id}/fulfil`,
      body,
      undefined,
      true,
    );
  }

   // get all products ordered by
   getAllOrderBy(partnerId: string): Observable<ProductObjectInterface> {
    return this.apiService.get<ProductObjectInterface>(`products/getAllOrderBy/${partnerId}`, undefined, undefined, true);
  }
   
}