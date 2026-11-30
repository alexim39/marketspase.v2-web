import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';
import { GuidesLibraryDesktopComponent } from './guides-library.component';
import { GuidesOverviewDesktopComponent } from './guides-overview.component';
import { GuidesPracticeDesktopComponent } from './guides-practice.component';
import { GuidesTalkDesktopComponent } from './guides-talk.component';

/** Desktop prospecting-guide command centre. */
@Component({
  selector: 'async-prospecting-guides-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GuidesLibraryDesktopComponent,
    GuidesOverviewDesktopComponent,
    GuidesPracticeDesktopComponent,
    GuidesTalkDesktopComponent,
    MatIconModule,
    RouterModule,
  ],
  templateUrl: './guides.component.html',
  styleUrls: ['./guides.component.scss'],
})
export class ProspectingGuidesDesktopComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);
}
