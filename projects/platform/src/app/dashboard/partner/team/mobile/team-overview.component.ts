import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { TeamPulseChartComponent } from '../pulse/team-pulse-chart.component';
import { TeamHubFacade } from '../state/team-hub.facade';

/** Mobile overview: pulse, priority preview, coaching shortcuts and rhythm. */
@Component({
  selector: 'async-team-overview-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, RouterModule, TeamPulseChartComponent],
  templateUrl: './team-overview.component.html',
  styleUrls: ['./team-overview.component.scss'],
})
export class TeamOverviewMobileComponent {
  protected readonly facade = inject(TeamHubFacade);
}
