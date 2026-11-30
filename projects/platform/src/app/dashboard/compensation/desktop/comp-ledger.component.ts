import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CompensationFacade, LedgerFilter } from '../state/compensation.facade';

/** Desktop commission ledger with search, filters, paging and statement export. */
@Component({
  selector: 'async-comp-ledger-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatIconModule],
  templateUrl: './comp-ledger.component.html',
  styleUrls: ['./comp-ledger.component.scss'],
})
export class CompLedgerDesktopComponent {
  protected readonly facade = inject(CompensationFacade);

  protected readonly filters: Array<{ id: LedgerFilter; label: string }> = [
    { id: 'all', label: 'All entries' },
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
