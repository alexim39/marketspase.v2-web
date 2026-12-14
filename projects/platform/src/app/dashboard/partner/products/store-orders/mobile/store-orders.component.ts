import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit } from '@angular/core';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { StoreService } from '../../../../../core/store/store.service';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';
import { StoreOrdersFacade } from '../state/store-orders.facade';
import { StoreOrdersInsightComponent } from '../insight/store-orders-insight.component';
import { StoreOrderCardComponent } from './store-order-card.component';

/**
 * Native mobile store order queue.
 *
 * Earnings, returns and a fulfilment-first order list. Each order card owns its
 * progress timeline, customer details and shipment actions.
 */
@Component({
  selector: 'async-store-orders-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    TitleCasePipe,
    MatButtonModule,
    MatIconModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    ErrorStateComponent,
    RouterModule,
    StoreOrderCardComponent,
    StoreOrdersInsightComponent,
  ],
  templateUrl: './store-orders.component.html',
  styleUrls: ['./store-orders.component.scss'],
})
export class StoreOrdersMobileComponent implements OnInit {
  private readonly facade = inject(StoreOrdersFacade);
  private readonly storeApi = inject(StoreService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly busyId = this.facade.busyId;
  protected readonly orders = this.facade.orders;
  protected readonly earnings = this.facade.earnings;
  protected readonly filter = this.facade.filter;
  protected readonly openReturns = this.facade.openReturns;
  protected readonly visibleOrders = this.facade.visibleOrders;

  protected readonly actionOrderCount = computed(() => (
    this.orders().filter((order) => ['paid', 'processing', 'shipped'].includes(order.status)).length
  ));

  protected readonly deliveredCount = computed(() => (
    this.orders().filter((order) => order.status === 'delivered').length
  ));

  ngOnInit(): void { this.facade.ensureLoaded(); }
  protected reload(): void { this.facade.reload(); }

  protected downloadStatement(): void {
    const now = new Date();
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const iso = (value: Date) => value.toISOString().slice(0, 10);
    this.storeApi.statement(iso(from), iso(now)).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (blob) => {
        if (typeof document === 'undefined') return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `marketspase-statement-${iso(from)}-${iso(now)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        this.ui.success('Statement downloaded');
      },
      error: (err: ApiError) => this.ui.error(userError(err)),
    });
  }
  protected setFilter(filter: Parameters<StoreOrdersFacade['setFilter']>[0]): void { this.facade.setFilter(filter); }
  protected decideReturn(request: Parameters<StoreOrdersFacade['decideReturn']>[0], action: 'approve' | 'reject' | 'receive'): void {
    this.facade.decideReturn(request, action);
  }
}
