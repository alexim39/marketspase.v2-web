import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { WalletService } from '../../../../core/wallet/wallet.service';
import { WalletTransaction } from '../../../../core/wallet/wallet.models';
import { CompensationService } from '../../../../core/compensation/compensation.service';
import { MyCompensation } from '../../../../core/compensation/compensation.models';
import { CampaignsService } from '../../../../core/campaigns/campaigns.service';
import { GrowthCampaign } from '../../../../core/campaigns/campaigns.models';
import { ApiError } from '../../../../core/http/api-error';
import { formatMoney, formatSignedMoney, isWalletCredit } from '../../../../core/format/money';

export type WalletStatusTone = 'neutral' | 'success' | 'warning' | 'danger';

const titleCase = (value: string): string => {
  const text = String(value ?? '').replace(/[_-]+/g, ' ').trim();
  return text ? text.replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Wallet movement';
};

/**
 * Shared wallet-dashboard state.
 *
 * Provided by the device-aware wrapper so the desktop and mobile views read
 * the exact same signals. `ensureLoaded()` is idempotent: resizing across the
 * 960px boundary swaps only the view and never repeats these requests.
 */
@Injectable()
export class WalletDashboardFacade {
  private readonly auth = inject(AuthService);
  private readonly wallet = inject(WalletService);
  private readonly compensationSvc = inject(CompensationService);
  private readonly campaignsSvc = inject(CampaignsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly error = signal<string | null>(null);
  readonly lastUpdated = signal<Date | null>(null);
  readonly balanceHidden = signal(false);
  readonly txs = signal<WalletTransaction[]>([]);
  readonly compensation = signal<MyCompensation | null>(null);
  readonly campaigns = signal<GrowthCampaign[]>([]);

  readonly user = computed(() => this.auth.currentUser());
  readonly balance = computed(() => Number(this.auth.currentUser()?.['balance'] ?? 0));
  readonly holderName = computed(() => {
    const user = this.auth.currentUser();
    const name = [user?.name, user?.surname].filter(Boolean).join(' ').trim();
    return name || 'Your wallet';
  });
  readonly holderMeta = computed(() => {
    const user = this.auth.currentUser();
    const rank = this.compensation()?.partner?.commissionRank
      || (user?.['commissionRank'] as string | undefined)
      || '';
    const handle = user?.username ? `@${user.username}` : '';
    return [rank, handle].filter(Boolean).join(' · ');
  });
  readonly holderInitials = computed(() => {
    const name = this.holderName();
    const parts = name.split(/\s+/).filter(Boolean);
    return parts.length > 1
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0]?.[0] ?? '?').toUpperCase();
  });

  readonly moneyIn = computed(() => this.txs().reduce(
    (sum, t) => isWalletCredit(t) ? sum + Math.abs(Number(t.amount) || 0) : sum,
    0,
  ));
  readonly moneyOut = computed(() => this.txs().reduce(
    (sum, t) => !isWalletCredit(t) ? sum + Math.abs(Number(t.amount) || 0) : sum,
    0,
  ));
  readonly netFlow = computed(() => this.moneyIn() - this.moneyOut());
  readonly txCount = computed(() => this.txs().length);
  readonly hasData = computed(
    () => this.txs().length > 0 || this.compensation() !== null || this.balance() !== 0,
  );

  readonly pendingCommissions = computed(() => Number(this.compensation()?.summary?.pending ?? 0));
  readonly releasedCommissions = computed(() => Number(this.compensation()?.summary?.released ?? 0));
  readonly totalCommissions = computed(() => this.pendingCommissions() + this.releasedCommissions());
  readonly releasedShare = computed(() => {
    const total = this.totalCommissions();
    return total > 0 ? Math.round((this.releasedCommissions() / total) * 100) : 0;
  });
  readonly campaignHeld = computed(() => this.campaigns()
    .filter((c) => c.status !== 'Ended' && c.status !== 'Cancelled')
    .reduce((sum, c) => sum + Number(c.budget?.remaining ?? 0), 0));
  readonly recent = computed(() => [...this.txs()]
    .sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')))
    .slice(0, 6));

  private started = false;

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.load(false);
  }

  reload(): void {
    if (this.refreshing() || this.loading()) return;
    this.load(true);
  }

  toggleBalanceVisibility(): void {
    this.balanceHidden.update((hidden) => !hidden);
  }

  isCreditTx(tx: WalletTransaction): boolean {
    return isWalletCredit(tx);
  }

  txTitle(tx: WalletTransaction): string {
    if (tx.transferId || /wallet transfer/i.test(tx.method ?? '')) {
      const who = tx.counterpartyName
        || (tx.counterpartyUsername ? `@${tx.counterpartyUsername}` : 'a member');
      if (/reversal/i.test(tx.method ?? '')) return `Transfer reversal · ${who}`;
      return tx.direction === 'in' ? `Received from ${who}` : `Sent to ${who}`;
    }
    return titleCase(tx.type || tx.method || 'Wallet movement');
  }

  txReference(tx: WalletTransaction): string {
    return tx.reference || tx.method || '—';
  }

  txStatusLabel(tx: WalletTransaction): string {
    const status = String(tx.status ?? '').trim();
    if (!status || status.toLowerCase() === 'unknown') return 'Recorded';
    return titleCase(status);
  }

  txStatusTone(tx: WalletTransaction): WalletStatusTone {
    const status = String(tx.status ?? '').toLowerCase();
    if (/success|complete|paid|released|credited|settled/.test(status)) return 'success';
    if (/pending|processing|queued|awaiting|review/.test(status)) return 'warning';
    if (/fail|declin|reject|reverse|void|cancel|expired/.test(status)) return 'danger';
    return isWalletCredit(tx) ? 'success' : 'neutral';
  }

  money(value: number, decimals = 2): string {
    return formatMoney(value, decimals);
  }

  creditMoney(value: number, credit: boolean): string {
    return formatSignedMoney(value, credit);
  }

  private load(isRefresh: boolean): void {
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.loading.set(true);
    }
    this.error.set(null);

    // Resolve the session first so WalletService can address the owner-scoped history.
    this.auth.me().pipe(
      catchError(() => of(null)),
      switchMap(() => forkJoin({
        txs: this.wallet.historyPage({ limit: 200, skip: 0 }).pipe(
          map((res) => res.data),
          catchError(() => of([])),
        ),
        compensation: this.compensationSvc.me().pipe(catchError(() => of(null))),
        campaigns: this.campaignsSvc.mine().pipe(catchError(() => of(null))),
      })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ txs, compensation, campaigns }) => {
        this.txs.set(txs ?? []);
        this.compensation.set(compensation?.data ?? null);
        this.campaigns.set(campaigns?.data ?? []);
        this.loading.set(false);
        this.refreshing.set(false);
        this.lastUpdated.set(new Date());
      },
      error: (err: ApiError) => {
        this.error.set(err.message);
        this.loading.set(false);
        this.refreshing.set(false);
      },
    });
  }
}
