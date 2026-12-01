import { Directive, inject, signal } from '@angular/core';
import { CartService } from './cart.service';
import { storeProductImage } from '../store.service';

/**
 * Shared cart surface helpers for the desktop order review and the native
 * mobile bag. Cart state, checkout keys and quantity rules stay in CartService.
 */
@Directive()
export abstract class StoreCartBase {
  protected readonly cart = inject(CartService);
  protected readonly confirmingClear = signal(false);

  protected imageUrl(image: string): string {
    return storeProductImage(image);
  }

  protected storeInitials(): string {
    return String(this.cart.storeName() || 'S').trim().slice(0, 1).toUpperCase();
  }

  protected requestClear(): void {
    this.confirmingClear.set(true);
  }

  protected cancelClear(): void {
    this.confirmingClear.set(false);
  }

  protected confirmClear(): void {
    this.cart.clear();
    this.confirmingClear.set(false);
  }
}
