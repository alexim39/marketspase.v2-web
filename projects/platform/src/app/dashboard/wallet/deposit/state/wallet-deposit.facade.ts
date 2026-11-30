import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { DepositMethod, WalletService } from '../../../../core/wallet/wallet.service';
import { ApiError, userError } from '../../../../core/http/api-error';
import { AuthService } from '../../../../core/auth/auth.service';

const PRESETS = [1000, 2500, 5000, 10000, 25000];
const MIN_NGN = 100;
const MAX_NGN = 1000000;

/** Shared deposit methods, amount and checkout handoff. */
@Injectable()
export class WalletDepositFacade {
  private readonly wallet = inject(WalletService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly presets = PRESETS;
  readonly min = MIN_NGN;
  readonly max = MAX_NGN;
  readonly amount = signal<number>(2500);
  readonly starting = signal(false);
  readonly error = signal<string | null>(null);
  readonly methods = signal<DepositMethod[]>([]);
  readonly method = signal<string>('paystack');
  readonly loadingMethods = signal(true);
  private started = false;

  readonly currentBalance = computed(() => {
    const user = this.auth.currentUser() as Record<string, unknown> | null;
    const value = Number(user?.['balance'] ?? 0);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  });
  readonly amountValue = computed(() => {
    const value = Number(this.amount());
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  });
  readonly validAmount = computed(() => this.amountValue() >= MIN_NGN && this.amountValue() <= MAX_NGN);
  readonly balanceAfter = computed(() => this.currentBalance() + (this.validAmount() ? this.amountValue() : 0));
  readonly selectedMethod = computed(() => this.methods().find((item) => item.id === this.method()) ?? null);
  readonly methodAccounts = computed(() => this.selectedMethod()?.accounts ?? []);
  readonly ready = computed(() =>
    this.validAmount()
    && !this.selectedDisabled()
    && !this.starting()
    && !this.loadingMethods());
  readonly enabledMethodCount = computed(() => this.methods().filter((item) => item.enabled).length);

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.loadMethods();
  }

  reloadMethods(): void {
    this.started = true;
    this.loadMethods();
  }

  private loadMethods(): void {
    this.loadingMethods.set(true);
    this.wallet
      .depositMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const list = (res.data ?? []).filter((m) => m && m.id);
          this.methods.set(list);
          const current = list.find((m) => m.id === this.method() && m.enabled);
          const first = current ?? list.find((m) => m.enabled) ?? list[0];
          if (first) this.method.set(first.id);
          this.loadingMethods.set(false);
        },
        error: () => {
          this.methods.set([{ id: 'paystack', kind: 'gateway', label: 'Card or bank payment', detail: 'Secure checkout for cards, bank transfer and USSD.', enabled: true }]);
          this.method.set('paystack');
          this.loadingMethods.set(false);
        },
      });
  }

  selectedDisabled(): boolean {
    const selected = this.methods().find((m) => m.id === this.method());
    return !!selected && !selected.enabled;
  }

  methodLabel(): string {
    return this.methods().find((m) => m.id === this.method())?.label ?? 'Pay';
  }

  methodIcon(id: string): string {
    const key = String(id ?? '').toLowerCase();
    if (key.includes('paystack') || key.includes('card')) return 'credit_card';
    if (key.includes('opay') || key.includes('wallet')) return 'account_balance_wallet';
    if (key.includes('bank') || key.includes('transfer')) return 'account_balance';
    if (key.includes('ussd')) return 'dialpad';
    return 'payments';
  }

  setAmount(value: number): void {
    this.amount.set(Number.isFinite(value) ? Math.max(0, value) : 0);
  }

  selectMethod(id: string): void {
    const selected = this.methods().find((item) => item.id === id);
    if (selected?.enabled) this.method.set(id);
  }

  valid(): boolean {
    return this.validAmount();
  }

  formError(): string | null {
    const a = Number(this.amount());
    if (!Number.isFinite(a)) return 'Enter an amount.';
    if (a < MIN_NGN) return `Minimum deposit is ₦${MIN_NGN.toLocaleString()}.`;
    if (a > MAX_NGN) return `Maximum deposit is ₦${MAX_NGN.toLocaleString()}.`;
    return null;
  }

  start(): void {
    if (!this.valid() || this.starting() || this.selectedDisabled()) return;
    this.starting.set(true);
    this.error.set(null);
    const request: Observable<{ data: { checkoutUrl?: string; cashierUrl?: string } }> = this.method() === 'paystack'
      ? this.wallet.initPaystackDeposit(Number(this.amount()))
      : this.wallet.initDeposit(Number(this.amount()));
    request
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const url = res.data?.checkoutUrl ?? res.data?.cashierUrl;
          if (!url) {
            this.starting.set(false);
            this.error.set('Checkout did not open — try again.');
            return;
          }
          window.location.href = url;
        },
        error: (err: ApiError) => {
          this.starting.set(false);
          this.error.set(userError(err));
        },
      });
  }
}
