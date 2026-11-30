import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';

/** Mobile talk track: conversation flow, common moments and tone rules. */
@Component({
  selector: 'async-guides-talk-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './guides-talk.component.html',
  styleUrls: ['./guides-talk.component.scss'],
})
export class GuidesTalkMobileComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);
}
