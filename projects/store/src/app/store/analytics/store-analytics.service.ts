import { isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, PLATFORM_ID, inject } from '@angular/core';
import { StoreService } from '../store.service';

const SESSION_KEY = 'ms_store_analytics_session_v1';

type StoreEventType =
  | 'store_view'
  | 'product_view'
  | 'add_to_cart'
  | 'checkout_started'
  | 'share_click'
  | 'whatsapp_click';

/**
 * Privacy-light first-party storefront analytics. The session key is random,
 * stored only in sessionStorage and never linked to a customer identity.
 */
@Injectable({ providedIn: 'root' })
export class StoreAnalyticsService {
  private readonly store = inject(StoreService);
  private readonly isBrowser: boolean;
  private readonly sessionKey: string;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
    this.sessionKey = this.isBrowser ? this.readSessionKey() : '';
  }

  /** Last-touch acquisition channel, e.g. whatsapp, instagram, direct. */
  channel(): string {
    if (!this.isBrowser) return '';
    try {
      const params = new URLSearchParams(window.location.search);
      return String(
        params.get('ref')
        || params.get('utm_source')
        || params.get('channel')
        || '',
      ).trim().slice(0, 40);
    } catch {
      return '';
    }
  }

  track(
    type: StoreEventType,
    payload: { slug: string; productId?: string | null },
  ): void {
    if (!this.isBrowser || !payload.slug || !this.sessionKey) return;
    this.store.trackEvent({
      type,
      slug: payload.slug,
      productId: payload.productId ?? null,
      sessionKey: this.sessionKey,
      channel: this.channel(),
      referrer: typeof document !== 'undefined' ? String(document.referrer ?? '').slice(0, 500) : '',
      path: typeof window !== 'undefined' ? String(window.location.pathname ?? '').slice(0, 300) : '',
    }).subscribe({ error: () => { /* analytics must never block shopping */ } });
  }

  private readSessionKey(): string {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY);
      if (stored && stored.length >= 8) return stored;
      const key = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
      sessionStorage.setItem(SESSION_KEY, key);
      return key;
    } catch {
      return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    }
  }
}
