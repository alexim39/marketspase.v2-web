import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { InsightsOverviewBase } from '../insights-overview.base';

/** Native mobile business pulse. */
@Component({
  selector: 'async-insights-overview-mobile',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [DecimalPipe, MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './insights.component.html',
  styleUrls: ['./insights.component.scss'],
})
export class InsightsOverviewMobileComponent extends InsightsOverviewBase {
  protected readonly exportOpen = signal(false);

  protected openExports(): void {
    this.exportOpen.set(true);
  }

  protected closeExports(): void {
    this.exportOpen.set(false);
  }
}
