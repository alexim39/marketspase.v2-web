import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';

/** Desktop talk track: conversation flow, common moments, tone rules and hand-off. */
@Component({
  selector: 'async-guides-talk-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './guides-talk.component.html',
  styleUrls: ['./guides-talk.component.scss'],
})
export class GuidesTalkDesktopComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);
}
