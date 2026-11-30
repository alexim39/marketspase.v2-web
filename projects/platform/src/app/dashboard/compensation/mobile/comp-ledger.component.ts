import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { CompensationFacade, LedgerFilter } from '../state/compensation.facade';

/** Mobile commission ledger with search, filters and paging. */
@Component({
  selector: 'async-comp-ledger-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatIconModule, RouterModule],
  templateUrl: './comp-ledger.component.html',
  styleUrls: ['./comp-ledger.component.scss'],
})
export class CompLedgerMobileComponent {
  protected readonly facade = inject(CompensationFacade);

  protected readonly filters: Array<{ id: LedgerFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'released', label: 'Released' },
    { id: 'pending', label: 'Pending' },
    { id: 'other', label: 'Voided' },
  ];

  protected countFor(filter: LedgerFilter): number {
    if (filter === 'released') return this.facade.releasedCount();
    if (filter === 'pending') return this.facade.pendingCount();
    if (filter === 'other') return this.facade.otherCount();
    return this.facade.data()?.entries.length ?? 0;
  }
}
