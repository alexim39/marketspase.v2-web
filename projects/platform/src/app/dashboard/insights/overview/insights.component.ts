import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { InsightsOverviewBase } from './insights-overview.base';

/**
 * Desktop business insights workspace — daily actions, funnel, team health,
 * recommendations, leadership and exports in one app view.
 */
@Component({
  selector: 'async-insights-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatIconModule, NgxEchartsDirective, PageSkeletonComponent, RouterModule],
  templateUrl: './insights.component.html',
  styleUrls: ['./insights.component.scss'],
})
export class InsightsOverviewComponent extends InsightsOverviewBase {}
