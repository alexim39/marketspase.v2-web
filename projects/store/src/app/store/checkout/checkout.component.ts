import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { FieldErrorComponent } from '@marketspase/shared/ui/field-error/field-error.component';
import { finalize } from 'rxjs';
import { CartService, StoreCartGroup } from '../cart/cart.service';
import { storeError, storeProductImage, saveOrderToken, StoreService } from '../store.service';

const CHECKOUT_FORM_KEY = 'ms_store_checkout_customer_v1';

@Component({
  selector: 'async-store-checkout',
  templateUrl: './checkout.component.html',
  styleUrls: ['./checkout.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CurrencyPipe, EmptyStateComponent, FieldErrorComponent, FormsModule, MatIconModule, PageHeaderComponent, RouterModule],
})
export class StoreCheckoutComponent implements OnInit {
  private readonly cartApi = inject(CartService);
  private readonly storesApi = inject(StoreService);

  protected readonly cart = this.cartApi;
  protected readonly groups = this.cart.groups;
  protected readonly checkoutDelivery = computed(() => (
    this.cart.deliveryFee() * Math.max(this.groups().length, 1)
  ));
  protected readonly checkoutTotal = computed(() => this.cart.subtotal() + this.checkoutDelivery());
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = {
    name: '',
    email: '',
    phone: '',
    street: '',
    city: '',
    state: '',
    country: 'Nigeria',
    note: '',
    consentToContact: false,
  };

  ngOnInit(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(CHECKOUT_FORM_KEY) ?? 'null') as Partial<typeof this.form> | null;
      if (saved && typeof saved === 'object') {
        Object.assign(this.form, saved);
      }
    } catch { /* ignore malformed saved checkout details */ }
  }

  protected persist(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(CHECKOUT_FORM_KEY, JSON.stringify(this.form));
    } catch { /* private mode: the in-memory form still works */ }
  }

  protected imageUrl(image: string): string {
    return storeProductImage(image);
  }

  protected groupTotal(group: StoreCartGroup): number {
    return group.subtotal + this.cart.deliveryFee();
  }

  protected submit(form: NgForm): void {
    const first = this.groups()[0];
    if (first) this.submitGroup(first, form);
  }

  protected submitGroup(group: StoreCartGroup, form: NgForm): void {
    if (this.submitting() || this.cart.isEmpty()) return;
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const baseKey = this.cart.ensureCheckoutKey();
    const idempotencyKey = `${baseKey}:${group.key}`.replace(/[^a-zA-Z0-9:_-]/g, '').slice(0, 100);
    this.storesApi.createOrder(this.cart.storeSlug(), {
      items: group.items.map((item) => ({
        storeProductId: item.storeProductId,
        quantity: item.quantity,
      })),
      customer: { ...this.form },
    }, idempotencyKey).pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: (response) => {
        saveOrderToken(response.data.order.reference, response.data.orderToken);
        window.location.assign(response.data.checkoutUrl);
      },
      error: (err: unknown) => {
        const status = Number((err as { status?: number })?.status ?? 0);
        const code = String((err as { code?: string })?.code ?? '');
        if (status === 400 || (status === 409 && code === 'IDEMPOTENCY_KEY_REUSED')) {
          this.cart.resetCheckoutKey();
        }
        this.error.set(storeError(err));
      },
    });
  }
}
