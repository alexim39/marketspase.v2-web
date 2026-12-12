import { environment } from '../../../environments/environment';

/**
 * One source of truth for public storefront links.
 *
 * Store pages (`/:username`, `/:username/product/:id`, `/lead/:username`) are
 * served by the store app, never by the platform dashboard. Building these
 * from `location.origin` or the platform host sends visitors to a 404.
 */
const trimBase = (value: string) => value.replace(/\/+$/, '');

/** Canonical public storefront origin. */
export const publicStoreBaseUrl = (): string => {
  const configured = String((environment as { storeUrl?: string }).storeUrl ?? '').trim();
  return trimBase(configured || 'https://store.marketspase.com');
};

/** Public storefront for a partner handle/slug. */
export const publicStorefrontUrl = (handle: string): string => {
  const slug = String(handle ?? '').trim();
  return slug ? `${publicStoreBaseUrl()}/${encodeURIComponent(slug)}` : publicStoreBaseUrl();
};

/** Public product page inside a specific reseller storefront. */
export const publicStoreProductUrl = (handle: string, productId: string): string => {
  const slug = String(handle ?? '').trim();
  const id = String(productId ?? '').trim();
  return slug && id
    ? `${publicStorefrontUrl(slug)}/product/${encodeURIComponent(id)}`
    : publicStorefrontUrl(slug);
};

/** Social-preview URL that carries the reseller product's Open Graph tags. */
export const publicStoreProductShareUrl = (handle: string, productId: string): string => {
  const slug = String(handle ?? '').trim();
  const id = String(productId ?? '').trim();
  const apiBase = String((environment as { apiUrl?: string }).apiUrl ?? '').replace(/\/+$/, '');
  if (!slug || !id || !apiBase) return publicStoreProductUrl(slug, id);
  return `${apiBase}/share/store/${encodeURIComponent(slug)}/product/${encodeURIComponent(id)}`;
};

/** Public personal lead page for a username. */
export const publicLeadPageUrl = (username: string): string => {
  const handle = String(username ?? '').trim();
  return handle
    ? `${publicStoreBaseUrl()}/lead/${encodeURIComponent(handle)}`
    : publicStoreBaseUrl();
};
