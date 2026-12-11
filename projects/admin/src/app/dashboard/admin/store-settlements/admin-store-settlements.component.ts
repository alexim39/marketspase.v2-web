import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { environment } from '../../../../environments/environment';
import { AdminStoreService } from '../../../core/store-admin/admin-store.service';
import { AdminSettlements, AdminStoreOrder } from '../../../core/store-admin/admin-store.models';
import { ApiError, userError } from '../../../core/http/api-error';
import { UiFeedbackService } from '../../../core/ui/ui-feedback.service';

/**
 * Escrow & settlements desk. The summary is global; the release queue only
 * contains delivered orders whose escrow is still held. Early releases are
 * explicit, reason-free but confirmed, money-moving decisions.
 */
@Component({
  selector: 'async-admin-store-settlements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './admin-store-settlements.component.html',
  styleUrls: ['./admin-store-settlements.component.scss'],
})
export class AdminStoreSettlementsComponent implements OnInit {
  private readonly storeApi = inject(AdminStoreService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly storeUrl = environment.storeUrl;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly summary = signal<AdminSettlements | null>(null);
  protected readonly heldOrders = signal<AdminStoreOrder[]>([]);
  protected readonly busyId = signal<string | null>(null);
  protected readonly releaseTarget = signal<AdminStoreOrder | null>(null);

  protected readonly queuePending = computed(
    () => this.heldOrders().reduce((sum, order) => sum + Number(order.amounts.partnerPending || 0), 0),
  );

  protected readonly dueNowCount = computed(
    () => this.heldOrders().filter((order) => !this.isEarly(order)).length,
  );

  protected readonly scheduledCount = computed(
    () => this.heldOrders().filter((order) => this.isEarly(order)).length,
  );

  protected readonly notYetDelivered = computed(() => {
    const summary = this.summary();
    if (!summary) return null;
    return Math.max(0, Number(summary.heldOrders || 0) - Number(summary.deliveredAwaitingRelease || 0));
  });

  protected readonly refreshing = computed(() => this.loading() || !!this.busyId());

  private loadRequest = 0;

  ngOnInit(): void {
    this.load();
  }

  protected reload(): void {
    this.load();
  }

  protected startRelease(order: AdminStoreOrder): void {
    if (this.busyId()) return;
    this.releaseTarget.set(order);
    this.actionError.set(null);
    this.scrollTo('release-action');
  }

  protected cancelRelease(): void {
    this.releaseTarget.set(null);
  }

  protected confirmRelease(): void {
    const target = this.releaseTarget();
    if (!target || this.busyId()) return;
    this.busyId.set(target.id);
    this.actionError.set(null);
    this.storeApi
      .releaseEscrow(target.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busyId.set(null)),
      )
      .subscribe({
        next: () => {
          this.ui.success('Escrow released to the partner wallet');
          this.cancelRelease();
          this.load();
        },
        error: (err: ApiError) => {
          const message = userError(err);
          this.actionError.set(message);
          this.ui.error(message);
        },
      });
  }

  protected isEarly(order: AdminStoreOrder): boolean {
    if (!order.escrow.releaseAt) return false;
    const at = new Date(order.escrow.releaseAt).getTime();
    return Number.isFinite(at) && at > Date.now();
  }

  protected releaseActionLabel(order: AdminStoreOrder): string {
    return this.isEarly(order) ? 'Release early' : 'Release escrow';
  }

  protected releaseTiming(order: AdminStoreOrder): string {
    if (!order.escrow.releaseAt) return 'Release not scheduled';
    const at = new Date(order.escrow.releaseAt).getTime();
    if (!Number.isFinite(at)) return 'Release not scheduled';
    const diff = at - Date.now();
    if (diff <= 0) return 'Due now';
    const days = Math.ceil(diff / 86_400_000);
    return days === 1 ? 'Due tomorrow' : `Due in ${days} days`;
  }

  protected money(value: number | null | undefined): string {
    if (value === null || value === undefined) return '–';
    return `₦${(Number(value) || 0).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
  }

  protected load(): void {
    const request = ++this.loadRequest;
    this.loading.set(true);
    this.error.set(null);
    this.actionError.set(null);
    this.cancelRelease();
    forkJoin([
      this.storeApi.settlements(),
      this.storeApi.orders({ status: 'delivered', limit: 200 }),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([summary, orders]) => {
          if (request !== this.loadRequest) return;
          this.summary.set(summary.data ?? null);
          const held = (orders.data ?? [])
            .filter((order) => order.escrow.status === 'held')
            .sort((a, b) => this.releaseTime(a) - this.releaseTime(b));
          this.heldOrders.set(held);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          if (request !== this.loadRequest) return;
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  private releaseTime(order: AdminStoreOrder): number {
    if (!order.escrow.releaseAt) return Number.MAX_SAFE_INTEGER;
    const time = new Date(order.escrow.releaseAt).getTime();
    return Number.isFinite(time) ? time : Number.MAX_SAFE_INTEGER;
  }

  private scrollTo(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }
}
