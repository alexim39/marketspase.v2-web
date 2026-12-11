import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import type { AdminActivationSummary } from '../../../core/onboarding/onboarding.models';

/**
 * Compact activation snapshot: the counts an operator needs before touching
 * the order and identity queues. Cards stay read-only; all decisions happen
 * in the workspaces below.
 */
@Component({
  selector: 'async-admin-activation-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatIconModule],
  template: `
    <section class="activation-summary" aria-label="Activation summary">
      @if (loading() && !summary()) {
        <div class="summary-grid" aria-hidden="true">
          @for (item of skeletons; track item) {
            <div class="summary-skeleton"></div>
          }
        </div>
      } @else if (summary(); as data) {
        <div class="summary-grid">
          <div class="summary-card">
            <span class="summary-icon"><mat-icon aria-hidden="true">groups</mat-icon></span>
            <div>
              <span>Accounts</span>
              <strong>{{ data.accounts.total | number }}</strong>
              <small>{{ data.accounts.members | number }} members · {{ data.accounts.partners | number }} partners</small>
            </div>
          </div>

          <div class="summary-card">
            <span class="summary-icon" [class.is-warn]="data.kyc.pending > 0">
              <mat-icon aria-hidden="true">verified_user</mat-icon>
            </span>
            <div>
              <span>Pending identity</span>
              <strong>{{ data.kyc.pending | number }}</strong>
              <small>{{ data.kyc.verified | number }} verified · {{ data.kyc.rejected | number }} rejected</small>
            </div>
          </div>

          <div class="summary-card">
            <span class="summary-icon" [class.is-warn]="data.orders.paid > 0">
              <mat-icon aria-hidden="true">local_shipping</mat-icon>
            </span>
            <div>
              <span>Orders to fulfil</span>
              <strong>{{ data.orders.paid | number }}</strong>
              <small>{{ data.orders.fulfilled | number }} fulfilled · {{ data.aging.paidOver3Days | number }} over 3d</small>
            </div>
          </div>

          <div class="summary-card">
            <span class="summary-icon is-ok"><mat-icon aria-hidden="true">payments</mat-icon></span>
            <div>
              <span>Activation revenue</span>
              <strong>₦{{ revenue() | number }}</strong>
              <small>{{ planMix() }}</small>
            </div>
          </div>

          <div class="summary-card">
            <span class="summary-icon is-info"><mat-icon aria-hidden="true">conversion_path</mat-icon></span>
            <div>
              <span>Allocation queue</span>
              <strong>{{ data.queue.queued | number }}</strong>
              <small>{{ data.queue.allocated | number }} allocated · {{ data.aging.queueOver7Days | number }} over 7d</small>
            </div>
          </div>
        </div>

        @if (attention(); as copy) {
          <div class="attention-strip" role="status">
            <mat-icon aria-hidden="true">schedule</mat-icon>
            <p><strong>Follow-up risk:</strong> {{ copy }}</p>
          </div>
        }
      } @else {
        <p class="summary-unavailable">Activation summary is unavailable right now. The queues below are still live.</p>
      }
    </section>
  `,
  styles: [`
    :host { display: block; }

    .activation-summary { display: flex; flex-direction: column; gap: 9px; }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
      gap: 9px;
    }
    .summary-skeleton {
      height: 76px;
      border: 1px solid var(--ms-line);
      border-radius: 13px;
      background: var(--ms-surface-3);
    }
    .summary-card {
      display: flex;
      min-width: 0;
      align-items: flex-start;
      gap: 9px;
      padding: 12px;
      border: 1px solid var(--ms-line);
      border-radius: 13px;
      background: var(--ms-surface);
    }
    .summary-icon {
      display: grid;
      width: 34px;
      height: 34px;
      flex: none;
      place-items: center;
      border-radius: 9px;
      background: var(--ms-primary-soft);
      color: var(--ms-primary-strong);
    }
    .summary-icon.is-warn { background: var(--ms-warning-soft); color: var(--ms-warning); }
    .summary-icon.is-ok { background: var(--ms-success-soft); color: var(--ms-success); }
    .summary-icon.is-info { background: var(--ms-info-soft); color: var(--ms-info); }
    .summary-icon mat-icon { width: 18px; height: 18px; font-size: 18px; }
    .summary-card > div { display: flex; min-width: 0; flex-direction: column; gap: 1px; }
    .summary-card > div > span {
      color: var(--ms-text-muted);
      font-size: 0.66rem;
      font-weight: 750;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .summary-card strong {
      overflow: hidden;
      font-size: 1.22rem;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.02em;
      line-height: 1.12;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .summary-card small {
      overflow: hidden;
      color: var(--ms-text-muted);
      font-size: 0.68rem;
      line-height: 1.3;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .attention-strip {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 9px 11px;
      border: 1px solid color-mix(in srgb, var(--ms-warning) 30%, var(--ms-line));
      border-radius: 11px;
      background: color-mix(in srgb, var(--ms-warning-soft) 55%, var(--ms-surface));
    }
    .attention-strip mat-icon { width: 17px; height: 17px; flex: none; font-size: 17px; color: var(--ms-warning); }
    .attention-strip p { margin: 0; color: var(--ms-text-muted); font-size: 0.73rem; line-height: 1.4; }
    .attention-strip strong { color: var(--ms-text); }

    .summary-unavailable { margin: 0; color: var(--ms-text-muted); font-size: 0.78rem; }
  `],
})
export class AdminActivationSummaryComponent {
  readonly summary = input<AdminActivationSummary | null>(null);
  readonly loading = input(false);

  protected readonly skeletons = [1, 2, 3, 4, 5];

  protected readonly revenue = computed(() => {
    const plans = this.summary()?.plans;
    if (!plans) return 0;
    return (plans.essential.revenue ?? 0) + (plans.signature.revenue ?? 0) + (plans.upgrades.revenue ?? 0);
  });

  protected readonly planMix = computed(() => {
    const plans = this.summary()?.plans;
    if (!plans) return '';
    const parts = [
      `${plans.essential.orders} Essential`,
      `${plans.signature.orders} Signature`,
    ];
    if (plans.upgrades.orders > 0) parts.push(`${plans.upgrades.orders} upgrades`);
    return parts.join(' · ');
  });

  protected readonly attention = computed(() => {
    const aging = this.summary()?.aging;
    if (!aging) return null;
    const parts: string[] = [];
    if (aging.queueOver14Days > 0) parts.push(`${aging.queueOver14Days} queue ${aging.queueOver14Days === 1 ? 'entry' : 'entries'} over 14 days`);
    else if (aging.queueOver7Days > 0) parts.push(`${aging.queueOver7Days} queue ${aging.queueOver7Days === 1 ? 'entry' : 'entries'} over 7 days`);
    else if (aging.queueOver3Days > 0) parts.push(`${aging.queueOver3Days} queue ${aging.queueOver3Days === 1 ? 'entry' : 'entries'} over 3 days`);
    if (aging.paidOver7Days > 0) parts.push(`${aging.paidOver7Days} paid ${aging.paidOver7Days === 1 ? 'order' : 'orders'} over 7 days`);
    else if (aging.paidOver3Days > 0) parts.push(`${aging.paidOver3Days} paid ${aging.paidOver3Days === 1 ? 'order' : 'orders'} over 3 days`);
    return parts.length > 0 ? parts.join(' · ') : null;
  });
}
