import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { formatMoney } from '../../../../core/format/money';
import { TeamPulseChartComponent } from '../pulse/team-pulse-chart.component';
import { TeamHubFacade } from '../state/team-hub.facade';

/** Desktop health: pulse, recommendations, momentum, training and forecast. */
@Component({
  selector: 'async-team-health-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule, TeamPulseChartComponent],
  templateUrl: './team-health.component.html',
  styleUrls: ['./team-health.component.scss'],
})
export class TeamHealthDesktopComponent {
  protected readonly facade = inject(TeamHubFacade);

  protected percent(count: number): number {
    const total = this.facade.trainingStats().total;
    return total ? Math.round((count / total) * 100) : 0;
  }

  protected money(value: number): string {
    return formatMoney(value, 0);
  }

  protected deltaLabel(value: number): string {
    const amount = Number(value) || 0;
    return `${amount >= 0 ? '+' : ''}${amount.toFixed(0)}%`;
  }
}
