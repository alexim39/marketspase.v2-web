import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { ProspectLead } from '../../lead-pipeline/lead.models';
import { PipelineBoardFacade } from '../state/pipeline-board.facade';

/** One mobile lead card with a single-tap next step and stage picker entry point. */
@Component({
  selector: 'async-pipeline-board-card-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, RouterModule],
  templateUrl: './board-card.component.html',
  styleUrls: ['./board-card.component.scss'],
})
export class PipelineBoardCardMobileComponent {
  readonly lead = input.required<ProspectLead>();
  readonly moveRequested = output<ProspectLead>();
  protected readonly board = inject(PipelineBoardFacade);
}
