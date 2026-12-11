import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { ApiError, userError } from '../../../core/http/api-error';
import { OnboardingService } from '../../../core/onboarding/onboarding.service';
import {
  AdminActivationOrder,
  AdminActivationSummary,
  AdminKycSubmission,
} from '../../../core/onboarding/onboarding.models';
import { AdminActivationSummaryComponent } from './admin-activation-summary.component';

type Tab = 'orders' | 'kyc';

interface OrderEvent {
  label: string;
  at: string;
}

const ORDERS_LIMIT = 25;
const KYC_LIMIT = 25;

/**
 * Activation operations desk. Starter orders and identity checks share one
 * page because they are two halves of the same onboarding decision. Orders
 * and KYC records are reviewed in a master/detail workspace; fulfilment and
 * verification require explicit confirmation, refunds and rejections require
 * a reason, and every decision is audited by the API.
 */
@Component({
  selector: 'async-admin-activation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AdminActivationSummaryComponent,
    DatePipe,
    DecimalPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSnackBarModule,
    PageHeaderComponent,
  ],
  templateUrl: './admin-activation.component.html',
  styleUrls: ['./admin-activation.component.scss'],
})
export class AdminActivationComponent implements OnInit {
  private readonly onboarding = inject(OnboardingService);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tab = signal<Tab>('orders');

  protected readonly summary = signal<AdminActivationSummary | null>(null);
  protected readonly summaryLoading = signal(true);

  protected readonly orders = signal<AdminActivationOrder[]>([]);
  protected readonly ordersTotal = signal(0);
  protected readonly ordersPage = signal(1);
  protected readonly ordersPages = signal(1);
  protected readonly ordersLoading = signal(false);
  protected readonly ordersError = signal<string | null>(null);
  protected readonly orderStatus = signal('');
  protected readonly orderTier = signal('');
  protected readonly selectedOrderId = signal<string | null>(null);

  protected readonly kycRows = signal<AdminKycSubmission[]>([]);
  protected readonly kycTotal = signal(0);
  protected readonly kycPage = signal(1);
  protected readonly kycPages = signal(1);
  protected readonly kycLoading = signal(false);
  protected readonly kycError = signal<string | null>(null);
  protected readonly kycStatus = signal('pending');
  protected readonly selectedKycId = signal<string | null>(null);

  protected readonly actionError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly fulfilTarget = signal<AdminActivationOrder | null>(null);
  protected readonly refundTarget = signal<AdminActivationOrder | null>(null);
  protected readonly refundReason = signal('');
  protected readonly verifyTarget = signal<AdminKycSubmission | null>(null);
  protected readonly rejectTarget = signal<AdminKycSubmission | null>(null);
  protected readonly rejectNote = signal('');

  protected readonly orderStatusFilters = [
    { label: 'All', value: '' },
    { label: 'Paid', value: 'Paid' },
    { label: 'Fulfilled', value: 'Fulfilled' },
    { label: 'Refunded', value: 'Refunded' },
    { label: 'Cancelled', value: 'Cancelled' },
  ];

  protected readonly tierFilters = [
    { label: 'All plans', value: '' },
    { label: 'Essential', value: 'essential' },
    { label: 'Signature', value: 'signature' },
  ];

  protected readonly kycFilters = [
    { label: 'Pending', value: 'pending' },
    { label: 'Verified', value: 'verified' },
    { label: 'Rejected', value: 'rejected' },
    { label: 'All', value: '' },
  ];

  protected readonly selectedOrder = computed(
    () => this.orders().find((order) => order.id === this.selectedOrderId()) ?? null,
  );

  protected readonly selectedKyc = computed(
    () => this.kycRows().find((row) => row.partner.id === this.selectedKycId()) ?? null,
  );

  protected readonly paidWaiting = computed(() => this.summary()?.orders.paid ?? null);
  protected readonly kycWaiting = computed(() => this.summary()?.kyc.pending ?? null);

  protected readonly refreshing = computed(
    () => this.summaryLoading() || this.ordersLoading() || this.kycLoading() || !!this.busyId(),
  );

  protected readonly hasOrderFilters = computed(() => !!this.orderStatus() || !!this.orderTier());

  protected readonly ordersPageStart = computed(
    () => (this.ordersTotal() === 0 ? 0 : (this.ordersPage() - 1) * ORDERS_LIMIT + 1),
  );
  protected readonly ordersPageEnd = computed(
    () => Math.min(this.ordersPage() * ORDERS_LIMIT, this.ordersTotal()),
  );
  protected readonly kycPageStart = computed(
    () => (this.kycTotal() === 0 ? 0 : (this.kycPage() - 1) * KYC_LIMIT + 1),
  );
  protected readonly kycPageEnd = computed(
    () => Math.min(this.kycPage() * KYC_LIMIT, this.kycTotal()),
  );

  protected readonly selectedOrderEvents = computed(() => {
    const order = this.selectedOrder();
    return order ? this.orderEvents(order) : [];
  });

  protected readonly selectedKycLegacy = computed(() => {
    const row = this.selectedKyc();
    return !!row && !row.idType && !row.idLast4 && !row.dateOfBirth && !row.address;
  });

  private summaryRequest = 0;
  private ordersRequest = 0;
  private kycRequest = 0;

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.cancelOrderAction();
    this.cancelKycAction();
    this.loadSummary();
    this.loadOrders();
    this.loadKyc();
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    this.actionError.set(null);
    this.cancelOrderAction();
    this.cancelKycAction();
    if (tab === 'orders') this.ensureOrderSelection(this.orders());
    else this.ensureKycSelection(this.kycRows());
  }

  protected setOrderStatus(status: string): void {
    if (this.orderStatus() === status) return;
    this.orderStatus.set(status);
    this.ordersPage.set(1);
    this.resetOrderList();
    this.loadOrders();
  }

  protected setOrderTier(tier: string): void {
    if (this.orderTier() === tier) return;
    this.orderTier.set(tier);
    this.ordersPage.set(1);
    this.resetOrderList();
    this.loadOrders();
  }

  protected clearOrderFilters(): void {
    this.orderStatus.set('');
    this.orderTier.set('');
    this.ordersPage.set(1);
    this.resetOrderList();
    this.loadOrders();
  }

  protected ordersPageBy(direction: 1 | -1): void {
    const next = this.ordersPage() + direction;
    if (next < 1 || next > this.ordersPages()) return;
    this.ordersPage.set(next);
    this.resetOrderList();
    this.loadOrders();
  }

  protected setKycStatus(status: string): void {
    if (this.kycStatus() === status) return;
    this.kycStatus.set(status);
    this.kycPage.set(1);
    this.resetKycList();
    this.loadKyc();
  }

  protected kycPageBy(direction: 1 | -1): void {
    const next = this.kycPage() + direction;
    if (next < 1 || next > this.kycPages()) return;
    this.kycPage.set(next);
    this.resetKycList();
    this.loadKyc();
  }

  protected viewFulfilledOrders(): void {
    this.setOrderStatus('Fulfilled');
  }

  protected viewVerifiedKyc(): void {
    this.setKycStatus('verified');
  }

  protected viewAllKyc(): void {
    this.setKycStatus('');
  }

  protected orderEmptyTitle(): string {
    if (this.orderStatus() === 'Paid') return 'No paid orders waiting';
    if (this.hasOrderFilters()) return 'No orders match';
    return 'No activation orders yet';
  }

  protected orderEmptyMessage(): string {
    if (this.orderStatus() === 'Paid') {
      return 'Every paid starter order in this view has been fulfilled. Switch to Fulfilled to review the completed history.';
    }
    if (this.hasOrderFilters()) {
      return 'Try another status or plan, or reset the filters to see every order.';
    }
    return 'Starter-product orders will appear here as members complete activation.';
  }

  protected kycEmptyTitle(): string {
    if (this.kycStatus() === 'pending') return 'No identity checks waiting';
    if (!this.kycStatus()) return 'No identity checks yet';
    return 'No identity checks match';
  }

  protected kycEmptyMessage(): string {
    if (this.kycStatus() === 'pending') {
      return 'New submissions appear here for manual review. Verified and rejected records stay available under their filters.';
    }
    if (!this.kycStatus()) {
      return 'Identity submissions appear here when members complete their KYC step.';
    }
    return 'Try another status filter to see the rest of the identity review history.';
  }

  protected selectOrder(order: AdminActivationOrder, reveal = true): void {
    this.selectedOrderId.set(order.id);
    this.actionError.set(null);
    this.cancelOrderAction();
    if (reveal && this.isNarrow()) this.scrollTo('order-detail');
  }

  protected clearOrderSelection(): void {
    this.selectedOrderId.set(null);
    this.cancelOrderAction();
    if (this.isNarrow()) this.scrollTo('orders-list');
  }

  protected selectKyc(row: AdminKycSubmission, reveal = true): void {
    this.selectedKycId.set(row.partner.id);
    this.actionError.set(null);
    this.cancelKycAction();
    if (reveal && this.isNarrow()) this.scrollTo('kyc-detail');
  }

  protected clearKycSelection(): void {
    this.selectedKycId.set(null);
    this.cancelKycAction();
    if (this.isNarrow()) this.scrollTo('kyc-list');
  }

  protected startFulfil(order: AdminActivationOrder): void {
    if (this.busyId() || this.ordersLoading()) return;
    this.refundTarget.set(null);
    this.refundReason.set('');
    this.fulfilTarget.set(order);
    this.actionError.set(null);
    this.scrollTo('order-action');
  }

  protected cancelOrderAction(): void {
    this.fulfilTarget.set(null);
    this.refundTarget.set(null);
    this.refundReason.set('');
  }

  protected submitFulfil(): void {
    const target = this.fulfilTarget();
    if (!target || this.busyId()) return;
    this.busyId.set(target.id);
    this.actionError.set(null);
    this.onboarding
      .fulfillOrder(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busyId.set(null)))
      .subscribe({
        next: (response) => {
          const release = response.data?.autoRelease;
          if (release?.released) {
            const count = release.released;
            this.snack.open(
              `Order fulfilled — ${count} commission ${count === 1 ? 'entry' : 'entries'} released`,
              'Close',
              { duration: 5000 },
            );
          } else if (release?.error) {
            this.snack.open('Order fulfilled — commission release will retry automatically', 'Close', { duration: 5000 });
          } else {
            this.snack.open('Order marked fulfilled', 'Close', { duration: 3000 });
          }
          this.fulfilTarget.set(null);
          this.loadOrders();
          this.loadSummary();
        },
        error: (err: ApiError) => this.actionFailed(err),
      });
  }

  protected startRefund(order: AdminActivationOrder): void {
    if (this.busyId() || this.ordersLoading()) return;
    this.fulfilTarget.set(null);
    this.refundTarget.set(order);
    this.refundReason.set('');
    this.actionError.set(null);
    this.scrollTo('order-action');
  }

  protected submitRefund(): void {
    const target = this.refundTarget();
    const reason = this.refundReason().trim();
    if (!target || reason.length < 3 || this.busyId()) return;
    this.busyId.set(target.id);
    this.actionError.set(null);
    this.onboarding
      .refundOrder(target.id, reason)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busyId.set(null)))
      .subscribe({
        next: () => {
          this.snack.open('Order refunded and wallet credited', 'Close', { duration: 4000 });
          this.cancelOrderAction();
          this.loadOrders();
          this.loadKyc();
          this.loadSummary();
        },
        error: (err: ApiError) => this.actionFailed(err),
      });
  }

  protected startVerify(row: AdminKycSubmission): void {
    if (this.busyId() || this.kycLoading()) return;
    this.rejectTarget.set(null);
    this.rejectNote.set('');
    this.verifyTarget.set(row);
    this.actionError.set(null);
    this.scrollTo('kyc-action');
  }

  protected cancelKycAction(): void {
    this.verifyTarget.set(null);
    this.rejectTarget.set(null);
    this.rejectNote.set('');
  }

  protected submitVerify(): void {
    const target = this.verifyTarget();
    if (!target || this.busyId()) return;
    this.busyId.set(target.partner.id);
    this.actionError.set(null);
    this.onboarding
      .verifyKyc(target.partner.id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busyId.set(null)))
      .subscribe({
        next: () => {
          this.snack.open('Identity verified', 'Close', { duration: 3000 });
          this.verifyTarget.set(null);
          this.loadKyc();
          this.loadSummary();
        },
        error: (err: ApiError) => this.actionFailed(err),
      });
  }

  protected startReject(row: AdminKycSubmission): void {
    if (this.busyId() || this.kycLoading()) return;
    this.verifyTarget.set(null);
    this.rejectTarget.set(row);
    this.rejectNote.set('');
    this.actionError.set(null);
    this.scrollTo('kyc-action');
  }

  protected submitReject(): void {
    const target = this.rejectTarget();
    const note = this.rejectNote().trim();
    if (!target || note.length < 3 || this.busyId()) return;
    this.busyId.set(target.partner.id);
    this.actionError.set(null);
    this.onboarding
      .rejectKyc(target.partner.id, note)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busyId.set(null)))
      .subscribe({
        next: () => {
          this.snack.open('Identity submission rejected', 'Close', { duration: 3000 });
          this.cancelKycAction();
          this.loadKyc();
          this.loadSummary();
        },
        error: (err: ApiError) => this.actionFailed(err),
      });
  }

  private actionFailed(err: ApiError): void {
    const message = userError(err);
    this.actionError.set(message);
    this.snack.open(message, 'Close', { duration: 5000 });
  }

  protected planLabel(order: AdminActivationOrder): string {
    return order.tier === 'essential' ? 'Essential' : 'Signature';
  }

  protected planIcon(order: AdminActivationOrder): string {
    return order.tier === 'essential' ? 'inventory_2' : 'workspace_premium';
  }

  protected kindLabel(kind: string | undefined): string {
    return kind === 'upgrade' ? 'Upgrade' : 'Activation';
  }

  protected orderStatusClass(status: string): string {
    if (status === 'Paid') return 'status-pill is-info';
    if (status === 'Fulfilled') return 'status-pill is-ok';
    if (status === 'Refunded') return 'status-pill is-bad';
    return 'status-pill';
  }

  protected kycStatusClass(status: string): string {
    if (status === 'pending') return 'status-pill is-warn';
    if (status === 'verified') return 'status-pill is-ok';
    if (status === 'rejected') return 'status-pill is-bad';
    return 'status-pill';
  }

  protected kycStatusLabel(status: string): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  protected initials(name: string | null | undefined): string {
    return String(name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'M';
  }

  protected idTypeLabel(type: string | null | undefined): string {
    if (!type) return 'ID details not recorded';
    const labels: Record<string, string> = {
      nin: 'NIN',
      drivers_license: "Driver's licence",
      passport: 'Passport',
      voters_card: "Voter's card",
    };
    return labels[type] ?? type;
  }

  protected idEnding(row: AdminKycSubmission): string {
    return row.idLast4 ? `ending ${row.idLast4}` : '';
  }

  protected locationLabel(
    city: string | null | undefined,
    state: string | null | undefined,
  ): string {
    return [city, state].filter(Boolean).join(', ') || 'Location not recorded';
  }

  protected orderDestination(order: AdminActivationOrder): string {
    return [order.shipping.city, order.shipping.state].filter(Boolean).join(', ') || 'Destination not recorded';
  }

  protected memberContact(row: AdminKycSubmission): string {
    return [row.partner.email, row.partner.phone].filter(Boolean).join(' · ') || 'No contact on file';
  }

  protected kycSub(row: AdminKycSubmission): string {
    const id = row.idType
      ? `${this.idTypeLabel(row.idType)}${row.idLast4 ? ` ending ${row.idLast4}` : ''}`
      : '';
    const location = [row.city, row.state].filter(Boolean).join(', ');
    if (id && location) return `${id} · ${location}`;
    if (id) return id;
    if (location) return location;
    return 'Verification record';
  }

  protected waitingDays(date: string | null | undefined): number | null {
    if (!date) return null;
    const time = new Date(date).getTime();
    if (!Number.isFinite(time)) return null;
    return Math.max(0, Math.floor((Date.now() - time) / 86_400_000));
  }

  protected orderEvents(order: AdminActivationOrder): OrderEvent[] {
    return [
      { label: 'Order placed', at: order.createdAt },
      { label: 'Activated', at: order.activatedAt },
      { label: 'Fulfilled', at: order.fulfilledAt },
      { label: 'Refunded', at: order.refundedAt },
    ]
      .filter((event): event is OrderEvent => !!event.at)
      .sort((a, b) => this.time(a.at) - this.time(b.at));
  }

  protected openMember(id: string): void {
    void this.router.navigate(['/members', id]);
  }

  protected loadSummary(): void {
    const request = ++this.summaryRequest;
    this.summaryLoading.set(true);
    this.onboarding
      .summary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (request !== this.summaryRequest) return;
          this.summary.set(response.data ?? null);
          this.summaryLoading.set(false);
        },
        error: () => {
          if (request !== this.summaryRequest) return;
          this.summary.set(null);
          this.summaryLoading.set(false);
        },
      });
  }

  protected loadOrders(): void {
    const request = ++this.ordersRequest;
    this.ordersLoading.set(true);
    this.ordersError.set(null);
    this.onboarding
      .adminOrders({
        status: this.orderStatus() || undefined,
        tier: this.orderTier() || undefined,
        page: this.ordersPage(),
        limit: ORDERS_LIMIT,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (request !== this.ordersRequest) return;
          const items = response.data ?? [];
          const meta = response.meta;
          const total = meta?.total ?? 0;
          const pages = Math.max(1, meta?.pages ?? 1);
          const page = meta?.page ?? this.ordersPage();

          if (items.length === 0 && total > 0 && this.ordersPage() > pages) {
            this.ordersPage.set(pages);
            this.loadOrders();
            return;
          }

          this.orders.set(items);
          this.ordersTotal.set(total);
          this.ordersPages.set(pages);
          this.ordersPage.set(page);
          this.ordersLoading.set(false);
          this.ensureOrderSelection(items);
        },
        error: (err: ApiError) => {
          if (request !== this.ordersRequest) return;
          this.ordersError.set(userError(err));
          this.ordersLoading.set(false);
        },
      });
  }

  protected loadKyc(): void {
    const request = ++this.kycRequest;
    this.kycLoading.set(true);
    this.kycError.set(null);
    this.onboarding
      .adminKyc({
        status: this.kycStatus() || undefined,
        page: this.kycPage(),
        limit: KYC_LIMIT,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (request !== this.kycRequest) return;
          const rows = response.data ?? [];
          const meta = response.meta;
          const total = meta?.total ?? 0;
          const pages = Math.max(1, meta?.pages ?? 1);
          const page = meta?.page ?? this.kycPage();

          if (rows.length === 0 && total > 0 && this.kycPage() > pages) {
            this.kycPage.set(pages);
            this.loadKyc();
            return;
          }

          this.kycRows.set(rows);
          this.kycTotal.set(total);
          this.kycPages.set(pages);
          this.kycPage.set(page);
          this.kycLoading.set(false);
          this.ensureKycSelection(rows);
        },
        error: (err: ApiError) => {
          if (request !== this.kycRequest) return;
          this.kycError.set(userError(err));
          this.kycLoading.set(false);
        },
      });
  }

  private resetOrderList(): void {
    this.cancelOrderAction();
    this.orders.set([]);
    this.ordersTotal.set(0);
    this.selectedOrderId.set(null);
    this.actionError.set(null);
  }

  private resetKycList(): void {
    this.cancelKycAction();
    this.kycRows.set([]);
    this.kycTotal.set(0);
    this.selectedKycId.set(null);
    this.actionError.set(null);
  }

  private ensureOrderSelection(rows: AdminActivationOrder[]): void {
    const current = this.selectedOrderId();
    if (current && rows.some((order) => order.id === current)) return;
    if (rows.length > 0 && !this.isNarrow()) {
      this.selectOrder(rows[0], false);
      return;
    }
    this.selectedOrderId.set(null);
  }

  private ensureKycSelection(rows: AdminKycSubmission[]): void {
    const current = this.selectedKycId();
    if (current && rows.some((row) => row.partner.id === current)) return;
    if (rows.length > 0 && !this.isNarrow()) {
      this.selectKyc(rows[0], false);
      return;
    }
    this.selectedKycId.set(null);
  }

  private time(value: string | null | undefined): number {
    if (!value) return 0;
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : 0;
  }

  private isNarrow(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 1220px)').matches;
  }

  private scrollTo(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }
}
