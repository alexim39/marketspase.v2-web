import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';

/** Desktop practice checklist with progress and pipeline hand-off. */
@Component({
  selector: 'async-guides-practice-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './guides-practice.component.html',
  styleUrls: ['./guides-practice.component.scss'],
})
export class GuidesPracticeDesktopComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);
}
