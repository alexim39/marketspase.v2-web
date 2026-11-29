import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { ProspectLead } from '../../lead-pipeline/lead.models';
import { PipelineBoardFacade } from '../state/pipeline-board.facade';

/** One draggable desktop board card with quick stage actions. */
@Component({
  selector: 'async-pipeline-board-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, MatMenuModule, RouterModule],
  templateUrl: './board-card.component.html',
  styleUrls: ['./board-card.component.scss'],
})
export class PipelineBoardCardComponent {
  readonly lead = input.required<ProspectLead>();
  protected readonly board = inject(PipelineBoardFacade);
}
