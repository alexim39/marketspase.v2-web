import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { WalletDepositFacade } from '../state/wallet-deposit.facade';

/** Desktop wallet-deposit checkout. */
@Component({
  selector: 'async-wallet-deposit-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatIconModule, RouterModule],
  templateUrl: './wallet-deposit.component.html',
  styleUrls: ['./wallet-deposit.component.scss'],
})
export class WalletDepositDesktopComponent {
  protected readonly facade = inject(WalletDepositFacade);

  constructor() { this.facade.ensureLoaded(); }
}
