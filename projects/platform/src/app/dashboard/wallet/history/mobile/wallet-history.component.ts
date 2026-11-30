import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, HostListener, inject, OnInit, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { HistoryQuickFilter, WalletHistoryFacade } from '../state/wallet-history.facade';

const QUICK_FILTERS: Array<{ id: HistoryQuickFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'credit', label: 'Money in' },
  { id: 'debit', label: 'Money out' },
  { id: 'pending', label: 'Pending' },
];

/** Native mobile wallet ledger. */
@Component({
  selector: 'async-wallet-history-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './wallet-history.component.html',
  styleUrls: ['./wallet-history.component.scss'],
})
export class WalletHistoryMobileComponent implements OnInit {
  protected readonly vm = inject(WalletHistoryFacade);
  protected readonly filtersOpen = signal(false);
  protected readonly quickFilters = QUICK_FILTERS;
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('txSheet');

  protected readonly resultLabel = computed(() => {
    const count = this.vm.filtered().length;
    if (count === 0) return 'No transactions';
    return `${count} transaction${count === 1 ? '' : 's'}`;
  });

  constructor() {
    effect(() => {
      if (!this.vm.selected()) return;
      queueMicrotask(() => this.sheet()?.nativeElement.focus());
    });
  }

  ngOnInit(): void {
    this.vm.ensureLoaded();
  }

  @HostListener('document:keydown.escape')
  protected closeDetails(): void {
    if (this.vm.selected()) this.vm.clearSelection();
  }

  protected quickCount(id: HistoryQuickFilter): number {
    const counts = this.vm.counts();
    return counts[id];
  }

  protected toggleFilters(): void {
    this.filtersOpen.update((open) => !open);
  }
}
