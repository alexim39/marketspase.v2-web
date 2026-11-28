import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { finalize, forkJoin } from 'rxjs';
import { StoreService } from '../../../../../core/store/store.service';
import { StoreEarnings, StoreOrderSummary, StoreReturn } from '../../../../../core/store/store.models';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';

type Filter = 'action' | 'delivered' | 'all';

/** Shared store-order queue and fulfilment actions. */
@Injectable()
export class StoreOrdersFacade {
  private readonly storeApi = inject(StoreService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly orders = signal<StoreOrderSummary[]>([]);
  readonly returns = signal<StoreReturn[]>([]);
  readonly earnings = signal<StoreEarnings | null>(null);
  readonly filter = signal<Filter>('action');
  readonly drafts = signal<Record<string, { courier: string; trackingNumber: string }>>({});
  private started = false;

  readonly actionCount = computed(() => (
    this.orders().filter((order) => ['paid', 'processing', 'shipped'].includes(order.status)).length
    + this.returns().filter((request) => request.status === 'requested').length
  ));
  readonly openReturns = computed(() => this.returns().filter((request) => ['requested', 'approved', 'received'].includes(request.status)));
  readonly visibleOrders = computed(() => {
    const filter = this.filter();
    if (filter === 'all') return this.orders();
    if (filter === 'delivered') return this.orders().filter((order) => order.status === 'delivered');
    return this.orders().filter((order) => ['paid', 'processing', 'shipped'].includes(order.status));
  });

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.load();
  }

  reload(): void { this.load(); }

  setFilter(filter: Filter): void { this.filter.set(filter); }

  draft(order: StoreOrderSummary): { courier: string; trackingNumber: string } {
    return this.drafts()[order.id] ?? {
      courier: order.fulfilment?.courier ?? '',
      trackingNumber: order.fulfilment?.trackingNumber ?? '',
    };
  }

  setDraft(orderId: string, field: 'courier' | 'trackingNumber', value: unknown): void {
    this.drafts.update((drafts) => ({
      ...drafts,
      [orderId]: {
        courier: field === 'courier' ? String(value ?? '') : (drafts[orderId]?.courier ?? ''),
        trackingNumber: field === 'trackingNumber' ? String(value ?? '') : (drafts[orderId]?.trackingNumber ?? ''),
      },
    }));
  }

  async transition(order: StoreOrderSummary, status: 'processing' | 'shipped' | 'delivered'): Promise<void> {
    if (this.busyId()) return;
    if (status === 'shipped') {
      const draft = this.draft(order);
      if (!draft.courier.trim() || !draft.trackingNumber.trim()) {
        this.ui.info('Add the courier and tracking number before marking it shipped.');
        return;
      }
    }
    if (status === 'delivered') {
      const confirmed = await this.ui.confirm({
        title: 'Mark order delivered?',
        message: 'The escrow release window starts when you confirm delivery. Make sure the customer has received the order.',
        confirmText: 'Mark delivered',
        cancelText: 'Not yet',
        tone: 'warning',
        icon: 'local_shipping',
      });
      if (!confirmed) return;
    }

    const draft = this.draft(order);
    const body: Record<string, unknown> = { status };
    if (draft.courier.trim()) body['courier'] = draft.courier.trim();
    if (draft.trackingNumber.trim()) body['trackingNumber'] = draft.trackingNumber.trim();

    this.busyId.set(order.id);
    this.error.set(null);
    this.storeApi.updateOrder(order.id, body)
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: (response) => {
          this.orders.update((orders) => orders.map((item) => item.id === response.data.id ? response.data : item));
          this.ui.success(this.statusMessage(response.data.status));
          this.loadEarnings();
        },
        error: (err: ApiError) => this.error.set(userError(err)),
      });
  }

  decideReturn(request: StoreReturn, action: 'approve' | 'reject' | 'receive'): void {
    if (this.busyId()) return;
    this.busyId.set(`return:${request.id}`);
    this.error.set(null);
    this.storeApi.updateReturn(request.id, action, '')
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: (response) => {
          this.returns.update((rows) => rows.map((row) => row.id === response.data.id ? response.data : row));
          this.ui.success(`Return ${response.data.status}`);
        },
        error: (err: ApiError) => this.error.set(userError(err)),
      });
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending_payment: 'Awaiting payment',
      paid: 'Paid',
      processing: 'Processing',
      shipped: 'Shipped',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
      refunded: 'Refunded',
    };
    return labels[status] ?? status;
  }

  copyOrderAddress(order: StoreOrderSummary): void {
    const customer = order.customer;
    const address = `${customer.name}\n${customer.street}\n${customer.city}, ${customer.state}\n${customer.phone}`;
    const done = () => this.ui.success('Delivery address copied');
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(address).then(done, done);
    else done();
  }

  escrowLabel(order: StoreOrderSummary): string {
    if (order.escrow.status === 'released') return 'Released';
    if (order.escrow.status === 'held') return 'In escrow';
    return 'Not funded';
  }

  totalUnits(order: StoreOrderSummary): number {
    return order.items.reduce((sum, item) => sum + item.quantity, 0);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin([this.storeApi.orders(), this.storeApi.earnings(), this.storeApi.returns()])
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ([orders, earnings, returns]) => {
          this.orders.set(orders.data ?? []);
          this.earnings.set(earnings.data);
          this.returns.set(returns.data ?? []);
        },
        error: (err: ApiError) => this.error.set(userError(err)),
      });
  }

  private loadEarnings(): void {
    this.storeApi.earnings().subscribe({
      next: (response) => this.earnings.set(response.data),
      error: () => undefined,
    });
  }

  private statusMessage(status: string): string {
    if (status === 'processing') return 'Order moved to processing';
    if (status === 'shipped') return 'Order marked shipped';
    if (status === 'delivered') return 'Order delivered; escrow release scheduled';
    return 'Order updated';
  }
}
