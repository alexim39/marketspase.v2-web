import { ChangeDetectionStrategy, Component, HostListener, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { HistoryQuickFilter, WalletHistoryFacade } from '../state/wallet-history.facade';

const QUICK_FILTERS: Array<{ id: HistoryQuickFilter; label: string }> = [
  { id: 'all', label: 'All activity' },
  { id: 'credit', label: 'Money in' },
  { id: 'debit', label: 'Money out' },
  { id: 'pending', label: 'Pending' },
];

/** Desktop wallet ledger and transaction inspector. */
@Component({
  selector: 'async-wallet-history-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './wallet-history.component.html',
  styleUrls: ['./wallet-history.component.scss'],
})
export class WalletHistoryDesktopComponent implements OnInit {
  protected readonly vm = inject(WalletHistoryFacade);
  protected readonly quickFilters = QUICK_FILTERS;
  protected readonly pageSizes = [25, 50, 100];

  ngOnInit(): void {
    this.vm.ensureLoaded();
  }

  @HostListener('document:keydown.escape')
  protected closeDetails(): void {
    if (this.vm.selected()) this.vm.clearSelection();
  }

  protected quickCount(id: HistoryQuickFilter): number {
    return this.vm.counts()[id];
  }

  protected setPageSize(value: string): void {
    this.vm.setPage(0, Number(value) || 25);
  }
}
