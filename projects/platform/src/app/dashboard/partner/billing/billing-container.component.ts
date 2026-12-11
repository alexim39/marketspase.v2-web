import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { catchError, filter, of, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { PartnerInterface, PartnerService } from '../../../_common/services/partner.service';
import { HelpDialogComponent } from '../../../_common/help-dialog.component';
import { UiFeedbackService } from '../../../core/ui/ui-feedback.service';
import { userError } from '../../../core/http/api-error';
import { BillingDesktopComponent } from './desktop/billing.component';
import { BillingMobileComponent } from './mobile/billing.component';
import { BillingWithdrawComponent, WithdrawDialogData } from './billing-withdraw.component';
import {
  PaystackService,
  SavedWithdrawalAccount,
  TransactionInterface,
  WithdrawalResult,
} from './paystack.service';
import { BILLING_HELP_HTML } from './billing-help';

const EMPTY_TRANSACTIONS: TransactionInterface = { message: '', data: [] };

/**
 * Billing data owner.
 *
 * Loads the partner and their ledger once, then hands the same state to the
 * desktop and mobile views. Withdrawals and saved-account changes stay here so
 * both presentations update from a single source of truth.
 */
@Component({
  selector: 'async-billing-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BillingDesktopComponent,
    BillingMobileComponent,
    ErrorStateComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  template: `
    @if (loading()) {
      <async-page-skeleton layout="wallet" [rows]="3" label="billing" [showHeader]="false" />
    } @else if (partner(); as partner) {
      @if (device.isMobileView()) {
        <async-billing-mobile
          [partner]="partner"
          [transactions]="transactions()"
          [balance]="currentBalance()"
          [bonusBalance]="bonusBalance()"
          [savedAccounts]="savedAccounts()"
          [accountsMax]="accountsMax()"
          [removingAccountId]="removingAccountId()"
          [syncError]="loadError()"
          (withdraw)="withdrawFund($event)"
          (addAccount)="addAccount()"
          (removeAccount)="removeSavedAccount($event)"
          (refresh)="refreshPage()"
          (help)="openHelp()"
        />
      } @else {
        <async-billing-desktop
          [partner]="partner"
          [transactions]="transactions()"
          [balance]="currentBalance()"
          [bonusBalance]="bonusBalance()"
          [savedAccounts]="savedAccounts()"
          [accountsMax]="accountsMax()"
          [removingAccountId]="removingAccountId()"
          [syncError]="loadError()"
          (withdraw)="withdrawFund($event)"
          (addAccount)="addAccount()"
          (removeAccount)="removeSavedAccount($event)"
          (refresh)="refreshPage()"
          (help)="openHelp()"
        />
      }
    } @else {
      <div class="billing-state">
        <async-error-state
          [message]="loadError() ?? 'We could not load your billing details.'"
          context="your billing details"
        >
          <button type="button" class="state-btn" (click)="refreshPage()">Reload page</button>
          <a class="state-link" routerLink="/dashboard/wallet">Back to wallet</a>
        </async-error-state>
      </div>
    }
  `,
  styles: [`
    :host { display: block; }
    .billing-state {
      max-width: 760px;
      margin: 24px auto;
      padding: 18px;
      border: 1px solid var(--ms-line);
      border-radius: var(--ms-radius-2xl);
      background: var(--ms-surface);
    }
    .state-btn {
      display: inline-flex;
      min-height: 40px;
      align-items: center;
      padding: 0 12px;
      border: 1px solid var(--ms-primary);
      border-radius: 10px;
      background: var(--ms-primary);
      color: var(--ms-ink-text);
      cursor: pointer;
      font: inherit;
      font-size: 0.72rem;
      font-weight: 750;
    }
    .state-link {
      padding: 9px;
      color: var(--ms-primary-strong);
      font-size: 0.8rem;
      font-weight: 700;
      text-decoration: none;
    }
  `],
})
export class BillingContainerComponent implements OnInit {
  protected readonly device = inject(DeviceService);
  private readonly partnerService = inject(PartnerService);
  private readonly paystackService = inject(PaystackService);
  private readonly dialog = inject(MatDialog);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly partner = signal<PartnerInterface | null>(null);
  protected readonly transactions = signal<TransactionInterface>(EMPTY_TRANSACTIONS);
  protected readonly currentBalance = signal(0);
  protected readonly bonusBalance = signal(0);
  protected readonly savedAccounts = signal<SavedWithdrawalAccount[]>([]);
  protected readonly accountsMax = signal(5);
  protected readonly removingAccountId = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  ngOnInit(): void {
    this.partnerService.getSharedPartnerData$.pipe(
      takeUntilDestroyed(this.destroyRef),
      filter((partner): partner is PartnerInterface => !!partner),
      switchMap((partner) => {
        this.partner.set(partner);
        this.hydrateBalances(partner);
        return this.paystackService.getTransactions(partner._id).pipe(
          catchError((error) => {
            this.loadError.set(userError(error));
            return of<TransactionInterface>(EMPTY_TRANSACTIONS);
          }),
        );
      }),
    ).subscribe({
      next: (transactions) => {
        this.transactions.set(transactions ?? EMPTY_TRANSACTIONS);
        this.loadError.set(null);
        this.loading.set(false);
        this.loadSavedAccounts();
      },
      error: (error) => {
        this.loading.set(false);
        this.loadError.set(userError(error));
      },
    });
  }

  private hydrateBalances(partner: PartnerInterface): void {
    const bonus = Math.max(0, Number(partner.bonusBalance ?? 0));
    this.bonusBalance.set(bonus);
    this.currentBalance.set(Math.max(
      0,
      Number(partner.withdrawableBalance ?? (Number(partner.balance ?? 0) - bonus)),
    ));
  }

  private loadSavedAccounts(): void {
    this.paystackService.savedWithdrawalAccounts()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ accounts, max }) => {
          this.savedAccounts.set(Array.isArray(accounts) ? accounts : []);
          this.accountsMax.set(Math.max(1, Number(max) || 5));
        },
        error: () => { /* saved accounts are optional; the page still works */ },
      });
  }

  protected withdrawFund(account: SavedWithdrawalAccount | null = null): void {
    this.openWithdraw(account, false);
  }

  protected addAccount(): void {
    this.openWithdraw(null, true);
  }

  private openWithdraw(account: SavedWithdrawalAccount | null, startNew: boolean): void {
    const partner = this.partner();
    if (!partner) return;
    const activated = partner.capabilities?.activated === true || partner.accountState === 'partner';
    const kycVerified = partner.capabilities?.kycVerified === true || partner.kycStatus === 'verified';
    if (!activated) {
      this.ui.info('Activate your account with an Essential or Signature plan before withdrawing funds.');
      return;
    }
    if (!kycVerified) {
      this.ui.info('Complete identity verification before withdrawing funds.');
      return;
    }

    const data: WithdrawDialogData = {
      partner,
      accountId: account?.id ?? null,
      startNew,
    };
    const dialogRef = this.dialog.open<BillingWithdrawComponent, WithdrawDialogData, WithdrawalResult>(
      BillingWithdrawComponent,
      {
        data,
        width: '1040px',
        maxWidth: '96vw',
        panelClass: 'withdraw-dialog-panel',
      },
    );

    dialogRef.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((result) => {
      this.loadSavedAccounts();
      if (!result) return;
      if (typeof result.withdrawableBalance === 'number') {
        this.currentBalance.set(result.withdrawableBalance);
      } else if (typeof result.balance === 'number') {
        this.currentBalance.set(Math.max(0, result.balance - this.bonusBalance()));
      }
      if (typeof result.bonusBalance === 'number') {
        this.bonusBalance.set(Math.max(0, result.bonusBalance));
      }
      const current = this.partner();
      if (current && typeof result.balance === 'number') {
        this.partner.set({
          ...current,
          balance: result.balance,
          withdrawableBalance: this.currentBalance(),
          bonusBalance: this.bonusBalance(),
        });
      }
    });
  }

  protected async removeSavedAccount(account: SavedWithdrawalAccount): Promise<void> {
    if (this.removingAccountId()) return;
    const confirmed = await this.ui.confirm({
      title: 'Remove saved account?',
      message: `${account.bankName} •••• ${account.accountLast4} will be removed. You can add it again during a future withdrawal.`,
      confirmText: 'Remove account',
      tone: 'warning',
      icon: 'delete_outline',
    });
    if (!confirmed) return;

    this.removingAccountId.set(account.id);
    this.paystackService.deleteSavedWithdrawalAccount(account.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savedAccounts.update((rows) => rows.filter((row) => row.id !== account.id));
          this.removingAccountId.set(null);
          this.ui.success('Saved account removed');
        },
        error: (error) => {
          this.removingAccountId.set(null);
          this.ui.error(userError(error));
        },
      });
  }

  protected openHelp(): void {
    this.dialog.open(HelpDialogComponent, {
      maxWidth: '94vw',
      data: { help: BILLING_HELP_HTML },
    });
  }

  protected refreshPage(): void {
    if (typeof window !== 'undefined') window.location.reload();
  }
}
