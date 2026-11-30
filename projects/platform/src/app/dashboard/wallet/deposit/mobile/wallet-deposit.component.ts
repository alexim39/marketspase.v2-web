import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { WalletDepositFacade } from '../state/wallet-deposit.facade';

/** Native mobile wallet-deposit flow. */
@Component({
  selector: 'async-wallet-deposit-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatIconModule, MatMenuModule, MobilePageShellComponent, RouterModule],
  templateUrl: './wallet-deposit.component.html',
  styleUrls: ['./wallet-deposit.component.scss'],
})
export class WalletDepositMobileComponent {
  protected readonly facade = inject(WalletDepositFacade);

  constructor() { this.facade.ensureLoaded(); }
}
