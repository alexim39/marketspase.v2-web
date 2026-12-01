import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ProgressRingComponent } from '@marketspase/shared/ui/progress-ring/progress-ring.component';
import { StatusChipComponent } from '@marketspase/shared/ui/status-chip/status-chip.component';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { HelpDialogComponent } from '../../../../_common/help-dialog.component';
import { WalletTransaction } from '../../../../core/wallet/wallet.models';
import { WalletDashboardFacade } from '../state/wallet-dashboard.facade';
import { WalletCashflowChartComponent } from '../cashflow/wallet-cashflow-chart.component';
import { WALLET_HELP_HTML } from '../wallet-help';

/** Wallet dashboard — native desktop workspace. */
@Component({
  selector: 'async-wallet-dashboard-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DatePipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    ProgressRingComponent,
    RouterModule,
    StatusChipComponent,
    WalletCashflowChartComponent,
  ],
  templateUrl: './wallet-dashboard.component.html',
  styleUrls: ['./wallet-dashboard.component.scss'],
})
export class WalletDashboardDesktopComponent implements OnInit {
  private readonly facade = inject(WalletDashboardFacade);
  private readonly dialog = inject(MatDialog);

  protected readonly loading = this.facade.loading;
  protected readonly refreshing = this.facade.refreshing;
  protected readonly error = this.facade.error;
  protected readonly hasData = this.facade.hasData;
  protected readonly lastUpdated = this.facade.lastUpdated;
  protected readonly balance = this.facade.balance;
  protected readonly balanceHidden = this.facade.balanceHidden;
  protected readonly holderName = this.facade.holderName;
  protected readonly holderMeta = this.facade.holderMeta;
  protected readonly holderPhoto = this.facade.holderPhoto;
  protected readonly moneyIn = this.facade.moneyIn;
  protected readonly moneyOut = this.facade.moneyOut;
  protected readonly netFlow = this.facade.netFlow;
  protected readonly txCount = this.facade.txCount;
  protected readonly pendingCommissions = this.facade.pendingCommissions;
  protected readonly releasedCommissions = this.facade.releasedCommissions;
  protected readonly totalCommissions = this.facade.totalCommissions;
  protected readonly releasedShare = this.facade.releasedShare;
  protected readonly campaignHeld = this.facade.campaignHeld;
  protected readonly recent = this.facade.recent;

  protected readonly displayBalance = computed(() => (
    this.balanceHidden() ? '₦••••••' : this.facade.money(this.balance())
  ));

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected money(value: number, decimals = 2): string {
    return this.facade.money(value, decimals);
  }

  protected creditMoney(value: number, credit: boolean): string {
    return this.facade.creditMoney(value, credit);
  }

  protected netLabel(): string {
    const value = this.netFlow();
    return value > 0 ? `+${this.money(value)}` : this.money(value);
  }

  protected progressTone(): 'brand' | 'success' | 'warning' {
    if (this.totalCommissions() === 0) return 'brand';
    return this.releasedShare() >= 60 ? 'success' : 'warning';
  }

  protected isCreditTx(tx: WalletTransaction): boolean {
    return this.facade.isCreditTx(tx);
  }

  protected txTitle(tx: WalletTransaction): string {
    return this.facade.txTitle(tx);
  }

  protected txReference(tx: WalletTransaction): string {
    return this.facade.txReference(tx);
  }

  protected txStatusLabel(tx: WalletTransaction): string {
    return this.facade.txStatusLabel(tx);
  }

  protected txStatusTone(tx: WalletTransaction): 'neutral' | 'success' | 'warning' | 'danger' {
    return this.facade.txStatusTone(tx);
  }

  protected toggleBalanceVisibility(): void {
    this.facade.toggleBalanceVisibility();
  }

  protected refresh(): void {
    this.facade.reload();
  }

  protected showHelp(): void {
    this.dialog.open(HelpDialogComponent, {
      width: '560px',
      maxWidth: '92vw',
      data: { help: WALLET_HELP_HTML },
    });
  }
}
