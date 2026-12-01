import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterModule } from '@angular/router';
import { catchError, debounceTime, map, of, Subject, switchMap } from 'rxjs';
import { AvatarComponent } from '../../../_common/avatar.component';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiError, userError } from '../../../core/http/api-error';
import { PresenceStatus, statusOf } from '../../../core/presence/presence.service';
import { formatMoney } from '../../../core/format/money';
import { TransferService } from '../../../core/transfers/transfer.service';
import {
  TransferContext,
  TransferRecipient,
  WalletTransfer,
} from '../../../core/transfers/transfer.models';

type TransferStep = 'recipient' | 'amount' | 'review' | 'success';

const STEP_ORDER: TransferStep[] = ['recipient', 'amount', 'review'];

const newIdempotencyKey = (): string => {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return `trf-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
};

/** Native wallet-to-wallet transfer flow. */
@Component({
  selector: 'async-wallet-transfer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, RouterModule],
  templateUrl: './index.component.html',
  styleUrl: './index.component.scss',
})
export class WalletTransferComponent {
  private readonly transfers = inject(TransferService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lookupTerms = new Subject<string>();

  protected readonly step = signal<TransferStep>('recipient');
  protected readonly context = signal<TransferContext | null>(null);
  protected readonly loadingContext = signal(true);
  protected readonly contextError = signal<string | null>(null);

  protected readonly recipientQuery = signal('');
  protected readonly recipient = signal<TransferRecipient | null>(null);
  protected readonly lookupMatch = signal<TransferRecipient | null>(null);
  protected readonly lookupLoading = signal(false);
  protected readonly lookupDone = signal(false);
  protected readonly lookupError = signal<string | null>(null);

  protected readonly amount = signal('');
  protected readonly note = signal('');
  protected readonly password = signal('');
  protected readonly passwordVisible = signal(false);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly result = signal<WalletTransfer | null>(null);

  private idempotencyKey: string | null = null;

  protected readonly stepIndex = computed(() => {
    const index = STEP_ORDER.indexOf(this.step());
    return index >= 0 ? index : 3;
  });

  protected readonly amountValue = computed(() => {
    const value = Number(this.amount());
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  });

  protected readonly amountError = computed(() => {
    const raw = this.amount().trim();
    if (!raw) return '';
    const ctx = this.context();
    const value = this.amountValue();
    if (!Number.isFinite(value) || value <= 0) return 'Enter a valid amount.';
    if (ctx && value < ctx.minNgn) return `Minimum transfer is ${this.money(ctx.minNgn)}.`;
    if (ctx && value > ctx.maxNgn) return `Maximum transfer is ${this.money(ctx.maxNgn)}.`;
    if (ctx && value > ctx.availableNgn) {
      return `You can send up to ${this.money(ctx.availableNgn)} from available cash.`;
    }
    return '';
  });

  protected readonly canReview = computed(() => (
    !!this.recipient()
    && !!this.amount().trim()
    && !this.amountError()
    && !!this.context()?.canSend
  ));

  protected readonly quickAmounts = computed(() => {
    const max = this.context()?.maxNgn ?? 100_000;
    return [1_000, 5_000, 10_000, 20_000, 50_000].filter((value) => value <= max);
  });

  constructor() {
    this.loadContext();
    this.lookupTerms.pipe(
      debounceTime(350),
      switchMap((raw) => {
        const text = raw.trim();
        if (text.length < 3) {
          this.lookupLoading.set(false);
          this.lookupDone.set(false);
          this.lookupMatch.set(null);
          return of({ match: null, error: null });
        }
        this.lookupLoading.set(true);
        this.lookupDone.set(false);
        this.lookupError.set(null);
        return this.transfers.lookup(text).pipe(
          map((res) => ({ match: res.data?.match ?? null, error: null })),
          catchError((err: ApiError) => of({ match: null, error: userError(err) })),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ match, error }) => {
      this.lookupLoading.set(false);
      this.lookupDone.set(true);
      this.lookupMatch.set(match);
      this.lookupError.set(error);
    });
  }

  protected loadContext(): void {
    this.loadingContext.set(true);
    this.contextError.set(null);
    this.transfers.context().pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (res) => {
        this.context.set(res.data ?? null);
        this.loadingContext.set(false);
      },
      error: (err: ApiError) => {
        this.contextError.set(userError(err));
        this.loadingContext.set(false);
      },
    });
  }

  protected onRecipientInput(value: string): void {
    this.recipientQuery.set(value);
    this.recipient.set(null);
    this.lookupMatch.set(null);
    this.lookupDone.set(false);
    this.lookupError.set(null);
    this.lookupLoading.set(value.trim().length >= 3);
    this.resetIdempotency();
    this.lookupTerms.next(value);
  }

  protected chooseRecipient(match: TransferRecipient): void {
    if (match.isSelf) {
      this.lookupError.set('You cannot send money to yourself.');
      return;
    }
    this.recipient.set(match);
    this.lookupError.set(null);
    this.resetIdempotency();
    this.step.set('amount');
  }

  protected onAmountInput(value: string): void {
    const cleaned = String(value ?? '').replace(/[^\d.]/g, '');
    const firstDot = cleaned.indexOf('.');
    const normalized = firstDot < 0
      ? cleaned
      : `${cleaned.slice(0, firstDot + 1)}${cleaned.slice(firstDot + 1).replace(/\./g, '').slice(0, 2)}`;
    this.amount.set(normalized);
    this.submitError.set(null);
    this.resetIdempotency();
  }

  protected setQuickAmount(value: number): void {
    this.onAmountInput(String(value));
  }

  protected onNoteInput(value: string): void {
    this.note.set(String(value ?? '').slice(0, 140));
    this.resetIdempotency();
  }

  protected onPasswordInput(value: string): void {
    this.password.set(String(value ?? ''));
    this.submitError.set(null);
  }

  protected goToReview(): void {
    if (!this.canReview()) return;
    this.idempotencyKey ??= newIdempotencyKey();
    this.submitError.set(null);
    this.step.set('review');
  }

  protected back(): void {
    this.submitError.set(null);
    if (this.step() === 'review') {
      this.step.set('amount');
      return;
    }
    this.step.set('recipient');
  }

  protected submit(): void {
    const match = this.recipient();
    const ctx = this.context();
    if (!match || !ctx || this.submitting()) return;
    if (!this.password().trim()) {
      this.submitError.set('Enter your account password to confirm the transfer.');
      return;
    }
    if (this.amountError()) {
      this.submitError.set(this.amountError());
      return;
    }
    this.idempotencyKey ??= newIdempotencyKey();
    this.submitting.set(true);
    this.submitError.set(null);

    this.transfers.create({
      recipient: `@${match.username}`,
      amountNgn: this.amountValue(),
      note: this.note().trim(),
      password: this.password(),
      idempotencyKey: this.idempotencyKey,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.password.set('');
        this.passwordVisible.set(false);
        this.result.set(res.data ?? null);
        this.step.set('success');
        const newBalance = Math.max(0, Number(res.data?.senderBalanceAfter ?? ctx.balanceNgn));
        this.context.set({
          ...ctx,
          balanceNgn: newBalance,
          availableNgn: Math.max(0, newBalance - ctx.bonusBalanceNgn),
        });
        this.auth.me().pipe(catchError(() => of(null))).subscribe();
      },
      error: (err: ApiError) => {
        this.submitting.set(false);
        this.submitError.set(userError(err));
      },
    });
  }

  protected sendAnother(): void {
    this.step.set('recipient');
    this.recipientQuery.set('');
    this.recipient.set(null);
    this.lookupMatch.set(null);
    this.lookupDone.set(false);
    this.lookupError.set(null);
    this.amount.set('');
    this.note.set('');
    this.password.set('');
    this.passwordVisible.set(false);
    this.result.set(null);
    this.submitError.set(null);
    this.resetIdempotency();
    this.loadContext();
  }

  protected goToHistory(): void {
    void this.router.navigateByUrl('/dashboard/wallet/history');
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected money(value: number | null | undefined): string {
    return formatMoney(Number(value ?? 0), 2);
  }

  protected presenceOf(match: TransferRecipient | null): PresenceStatus {
    return statusOf(match?.lastSeenAt ?? null);
  }

  private resetIdempotency(): void {
    this.idempotencyKey = null;
  }
}
