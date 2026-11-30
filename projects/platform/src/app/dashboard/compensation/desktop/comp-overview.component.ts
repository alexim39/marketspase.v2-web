import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { CompensationFacade } from '../state/compensation.facade';
import { CompensationMapComponent } from '../map/compensation-map.component';

/** Desktop compensation overview: streams, earnings map, rank journey and actions. */
@Component({
  selector: 'async-comp-overview-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CompensationMapComponent, MatIconModule, RouterModule],
  templateUrl: './comp-overview.component.html',
  styleUrls: ['./comp-overview.component.scss'],
})
export class CompOverviewDesktopComponent {
  protected readonly facade = inject(CompensationFacade);

  protected readonly quickLinks = [
    { label: 'Wallet ledger', hint: 'Every wallet movement.', icon: 'receipt_long', link: '/dashboard/wallet/history', tone: 'primary' },
    { label: 'Payout settings', hint: 'Where released money goes.', icon: 'settings', link: '/dashboard/settings/billing', tone: 'sky' },
    { label: 'My store', hint: 'Create product commission.', icon: 'storefront', link: '/dashboard/products/my-store', tone: 'ok' },
    { label: 'Ask Ora', hint: 'One next earning move.', icon: 'auto_awesome', link: '/dashboard/ora', tone: 'warm' },
  ];
}
