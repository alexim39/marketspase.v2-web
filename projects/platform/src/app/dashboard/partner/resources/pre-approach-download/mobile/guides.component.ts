import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';
import { GuidesLibraryMobileComponent } from './guides-library.component';
import { GuidesOverviewMobileComponent } from './guides-overview.component';
import { GuidesPracticeMobileComponent } from './guides-practice.component';
import { GuidesTalkMobileComponent } from './guides-talk.component';

/** Native mobile prospecting-guide workspace. */
@Component({
  selector: 'async-prospecting-guides-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GuidesLibraryMobileComponent,
    GuidesOverviewMobileComponent,
    GuidesPracticeMobileComponent,
    GuidesTalkMobileComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    RouterModule,
  ],
  templateUrl: './guides.component.html',
  styleUrls: ['./guides.component.scss'],
})
export class ProspectingGuidesMobileComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);
}
