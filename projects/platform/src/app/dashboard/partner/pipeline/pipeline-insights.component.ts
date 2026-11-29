import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import type { ProspectStage } from '../prospects/lead-pipeline/lead.models';

export type PipelineInsightsStage = {
  stage: ProspectStage;
  count: number;
  percent: number;
  tone: string;
};

/** Pipeline-wide stage health and quick tools for the desktop desk. */
@Component({
  selector: 'async-pipeline-insights',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './pipeline-insights.component.html',
  styleUrls: ['./pipeline-insights.component.scss'],
})
export class PipelineInsightsComponent {
  readonly stageRows = input.required<PipelineInsightsStage[]>();
  readonly total = input(0);
  readonly conversionRate = input(0);
  readonly activeStage = input<ProspectStage | null>(null);

  readonly focusStage = output<ProspectStage>();

  protected stageLabel(stage: ProspectStage): string {
    return stage === 'In Negotiation' ? 'Negotiating' : stage;
  }
}
