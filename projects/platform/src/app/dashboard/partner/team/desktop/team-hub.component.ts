import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { TeamHubFacade } from '../state/team-hub.facade';
import { TeamGrowDesktopComponent } from './team-grow.component';
import { TeamHealthDesktopComponent } from './team-health.component';
import { TeamOverviewDesktopComponent } from './team-overview.component';
import { TeamPriorityDesktopComponent } from './team-priority.component';

/** Desktop team command centre. */
@Component({
  selector: 'async-team-hub-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    RouterModule,
    TeamGrowDesktopComponent,
    TeamHealthDesktopComponent,
    TeamOverviewDesktopComponent,
    TeamPriorityDesktopComponent,
  ],
  templateUrl: './team-hub.component.html',
  styleUrls: ['./team-hub.component.scss'],
})
export class TeamHubDesktopComponent {
  protected readonly facade = inject(TeamHubFacade);

  constructor() { this.facade.ensureLoaded(); }
}
