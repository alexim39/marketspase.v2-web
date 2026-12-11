import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PartnerInterface } from '../../../../_common/services/partner.service';
import { formatMoney } from '../../../../core/format/money';
import {
  SavedWithdrawalAccount,
  TransactionInterface,
} from '../paystack.service';
import { summarizeTransactions } from '../billing-summary';
import { TransactionsComponent } from '../transactions/transactions.component';

const MIN_WITHDRAWAL = 100;

/** Native mobile billing and withdrawal view. */
@Component({
  selector: 'async-billing-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    MobilePageShellComponent,
    RouterModule,
    TransactionsComponent,
  ],
  templateUrl: './billing.component.html',
  styleUrls: ['./billing.component.scss'],
})
export class BillingMobileComponent {
  readonly partner = input.required<PartnerInterface>();
  readonly transactions = input.required<TransactionInterface>();
  readonly balance = input(0);
  readonly bonusBalance = input(0);
  readonly savedAccounts = input<SavedWithdrawalAccount[]>([]);
  readonly accountsMax = input(5);
  readonly removingAccountId = input<string | null>(null);
  readonly syncError = input<string | null>(null);

  readonly withdraw = output<SavedWithdrawalAccount | null>();
  readonly addAccount = output<void>();
  readonly removeAccount = output<SavedWithdrawalAccount>();
  readonly refresh = output<void>();
  readonly help = output<void>();

  protected readonly minWithdrawal = MIN_WITHDRAWAL;
  protected readonly walletTotal = computed(() => this.balance() + this.bonusBalance());
  protected readonly activationReady = computed(() => {
    const partner = this.partner();
    return partner.capabilities?.activated === true || partner.accountState === 'partner';
  });
  protected readonly kycVerified = computed(() => {
    const partner = this.partner();
    return partner.capabilities?.kycVerified === true || partner.kycStatus === 'verified';
  });
  protected readonly canWithdraw = computed(() => (
    this.activationReady() && this.kycVerified() && this.balance() >= MIN_WITHDRAWAL
  ));
  protected readonly hasAccounts = computed(() => this.savedAccounts().length > 0);
  protected readonly accountCount = computed(() => this.savedAccounts().length);
  protected readonly activity = computed(() => summarizeTransactions(this.transactions()));
  protected readonly fullName = computed(() => (
    `${this.partner().name ?? ''} ${this.partner().surname ?? ''}`.trim() || 'MarketSpase partner'
  ));
  protected readonly initials = computed(() => {
    const partner = this.partner();
    const parts = [partner.name, partner.surname]
      .map((value) => String(value ?? '').trim())
      .filter(Boolean);
    return (parts.map((value) => value[0]).join('') || 'MS').slice(0, 2).toUpperCase();
  });
  protected readonly rankLabel = computed(() => this.partner().commissionRank ?? 'Partner');

  protected money(value: number | null | undefined, decimals = 2): string {
    return formatMoney(value, decimals);
  }

  protected bankMark(account: SavedWithdrawalAccount): string {
    const words = String(account.bankName ?? '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'BK';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }

  protected withdrawTo(account: SavedWithdrawalAccount | null = null): void {
    this.withdraw.emit(account);
  }

  protected addAnother(): void {
    this.addAccount.emit();
  }

  protected remove(account: SavedWithdrawalAccount): void {
    this.removeAccount.emit(account);
  }

  protected accountAria(account: SavedWithdrawalAccount): string {
    return `Withdraw to ${account.accountName}, ${account.bankName} account ending ${account.accountLast4}`;
  }
}
