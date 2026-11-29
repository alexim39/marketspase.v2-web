import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../../../_common/avatar.component';
import {
  ActivationBoardFacade,
  BoardFilter,
  BoardSort,
} from '../state/activation-board.facade';

/** Mobile activation queue with coaching playbooks and check-ins. */
@Component({
  selector: 'async-board-members-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, MatIconModule, RouterModule],
  templateUrl: './board-members.component.html',
  styleUrls: ['./board-members.component.scss'],
})
export class BoardMembersMobileComponent {
  protected readonly facade = inject(ActivationBoardFacade);

  protected readonly filters: Array<{ id: BoardFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'needs', label: 'Members' },
    { id: 'done', label: 'Partners' },
    { id: 'risk', label: 'At risk' },
  ];

  protected countFor(filter: BoardFilter): number {
    return filter === 'all'
      ? this.facade.items().length
      : filter === 'needs'
        ? this.facade.needWorkCount()
        : filter === 'done'
          ? this.facade.completedCount()
          : this.facade.atRiskCount();
  }

  protected onSort(event: Event): void {
    this.facade.setSort((event.target as HTMLSelectElement).value as BoardSort);
  }
}
