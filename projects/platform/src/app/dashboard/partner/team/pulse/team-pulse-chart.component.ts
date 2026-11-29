import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { formatMoney } from '../../../../core/format/money';
import { TeamHubFacade } from '../state/team-hub.facade';

/** Responsive team health card: active ratio plus 30-day momentum. */
@Component({
  selector: 'async-team-pulse-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatIconModule, RouterModule],
  templateUrl: './team-pulse-chart.component.html',
  styleUrls: ['./team-pulse-chart.component.scss'],
})
export class TeamPulseChartComponent {
  protected readonly facade = inject(TeamHubFacade);

  protected readonly total = this.facade.totalMembers;
  protected readonly active = this.facade.activeMembers;
  protected readonly recruits = this.facade.recruits;
  protected readonly teamVolume = this.facade.teamVolume;

  protected readonly donut = computed(() => {
    const total = this.total();
    if (total <= 0) return 'conic-gradient(var(--ms-line) 0 100%)';
    const activePercent = Math.max(0, Math.min(100, (this.active() / total) * 100));
    return `conic-gradient(var(--ms-success) 0 ${activePercent.toFixed(2)}%, var(--ms-line) ${activePercent.toFixed(2)}% 100%)`;
  });

  protected barWidth(value: number, other: number): number {
    const max = Math.max(Number(value) || 0, Number(other) || 0, 1);
    return Math.max(2, ((Number(value) || 0) / max) * 100);
  }

  protected deltaLabel(value: number): string {
    const amount = Number(value) || 0;
    return `${amount >= 0 ? '+' : ''}${amount.toFixed(0)}%`;
  }

  protected money(value: number): string {
    return formatMoney(value, 0);
  }

  protected donutLabel(): string {
    return `${this.active()} active out of ${this.total()} team members`;
  }
}
