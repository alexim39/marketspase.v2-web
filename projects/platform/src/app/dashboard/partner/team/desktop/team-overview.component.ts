import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { TeamPulseChartComponent } from '../pulse/team-pulse-chart.component';
import { TeamHubFacade } from '../state/team-hub.facade';

/** Desktop overview: pulse, priority queue, shortcuts and coaching rhythm. */
@Component({
  selector: 'async-team-overview-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, RouterModule, TeamPulseChartComponent],
  templateUrl: './team-overview.component.html',
  styleUrls: ['./team-overview.component.scss'],
})
export class TeamOverviewDesktopComponent {
  protected readonly facade = inject(TeamHubFacade);
}
