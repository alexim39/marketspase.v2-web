import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../_common/avatar.component';
import {
  TeamHubFacade,
  TeamPriorityFilter,
  TeamPrioritySort,
} from '../state/team-hub.facade';

/** Desktop priority table: the complete coaching queue with filters and search. */
@Component({
  selector: 'async-team-priority-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, RouterModule],
  templateUrl: './team-priority.component.html',
  styleUrls: ['./team-priority.component.scss'],
})
export class TeamPriorityDesktopComponent {
  protected readonly facade = inject(TeamHubFacade);

  protected readonly filters: Array<{ id: TeamPriorityFilter; label: string }> = [
    { id: 'all', label: 'All members' },
    { id: 'action', label: 'Action' },
    { id: 'training', label: 'Training' },
    { id: 'ontrack', label: 'On track' },
  ];

  protected countFor(filter: TeamPriorityFilter): number {
    const counts = this.facade.priorityCounts();
    return filter === 'all' ? counts.all : counts[filter];
  }

  protected onSort(event: Event): void {
    this.facade.setPrioritySort((event.target as HTMLSelectElement).value as TeamPrioritySort);
  }
}
