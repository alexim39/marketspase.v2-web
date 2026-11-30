import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';

/** Mobile practice checklist and hand-off into the live pipeline. */
@Component({
  selector: 'async-guides-practice-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './guides-practice.component.html',
  styleUrls: ['./guides-practice.component.scss'],
})
export class GuidesPracticeMobileComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);
}
