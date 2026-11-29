import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { TeamHubFacade } from '../state/team-hub.facade';
import { TeamGrowMobileComponent } from './team-grow.component';
import { TeamHealthMobileComponent } from './team-health.component';
import { TeamOverviewMobileComponent } from './team-overview.component';
import { TeamPriorityMobileComponent } from './team-priority.component';

/** Native mobile team command centre. */
@Component({
  selector: 'async-team-hub-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ErrorStateComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
    TeamGrowMobileComponent,
    TeamHealthMobileComponent,
    TeamOverviewMobileComponent,
    TeamPriorityMobileComponent,
  ],
  templateUrl: './team-hub.component.html',
  styleUrls: ['./team-hub.component.scss'],
})
export class TeamHubMobileComponent {
  protected readonly facade = inject(TeamHubFacade);

  constructor() { this.facade.ensureLoaded(); }
}
