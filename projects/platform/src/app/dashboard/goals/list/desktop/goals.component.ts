import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ChartThemeService } from '../../../../core/charts/chart-theme.service';
import type { EChartsCoreOption } from '../../../../core/charts/echarts-setup';
import { Goal, GoalKind } from '../../../../core/goals/goal.models';
import { GoalComposerFormComponent } from '../composer/goal-composer.component';
import { GoalFilter, GoalsFacade } from '../state/goals.facade';

/** Desktop personal goal-setting workspace. */
@Component({
  selector: 'async-goals-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GoalComposerFormComponent,
    MatIconModule,
    MatMenuModule,
    NgxEchartsDirective,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './goals.component.html',
  styleUrls: ['./goals.component.scss'],
})
export class GoalsDesktopComponent implements OnInit {
  protected readonly facade = inject(GoalsFacade);
  private readonly charts = inject(ChartThemeService);

  protected readonly filters = computed<Array<{ id: GoalFilter; label: string; count: number }>>(() => {
    const counts = this.facade.counts();
    return [
      { id: 'all', label: 'All goals', count: counts.all },
      { id: 'active', label: 'Active', count: counts.active },
      { id: 'behind', label: 'Behind pace', count: counts.behind },
      { id: 'complete', label: 'Complete', count: counts.complete },
      { id: 'closed', label: 'Closed', count: counts.closed },
    ];
  });

  protected readonly trendsChart = computed<EChartsCoreOption | null>(() => {
    const buckets = this.facade.trends();
    if (buckets.length === 0) return null;
    const palette = this.charts.palette();
    const axis = this.charts.axis();
    return {
      ...this.charts.base(),
      tooltip: {
        trigger: 'axis',
        valueFormatter: (value: number | string) => `₦${Number(value).toLocaleString('en-NG')}`,
      },
      grid: { left: 48, right: 10, top: 18, bottom: 26 },
      xAxis: { type: 'category', data: buckets.map((bucket) => bucket.label), ...axis },
      yAxis: { type: 'value', ...axis },
      series: [{
        type: 'bar',
        data: buckets.map((bucket) => bucket.total),
        itemStyle: { color: palette.gold, borderRadius: [5, 5, 0, 0] },
        emphasis: { itemStyle: { color: palette.info } },
        barMaxWidth: 38,
      }],
    };
  });

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected scrollToTrends(): void {
    document.getElementById('goals-trends')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected openComposer(kind?: GoalKind): void {
    this.facade.openCreate(kind);
    this.scrollToComposer();
  }

  protected editGoal(goal: Goal): void {
    this.facade.openEdit(goal);
    this.scrollToComposer();
  }

  private scrollToComposer(): void {
    window.setTimeout(() => {
      document.getElementById('goal-composer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }
}
