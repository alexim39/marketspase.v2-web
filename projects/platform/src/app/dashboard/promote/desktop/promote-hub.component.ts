import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import { PromoteFacade } from '../state/promote.facade';
import { PromoteOverviewDesktopComponent } from './promote-overview.component';
import { PromotePageDesktopComponent } from './promote-page.component';
import { PromoteShareDesktopComponent } from './promote-share.component';
import { PromoteToolsDesktopComponent } from './promote-tools.component';

/** Desktop lead-promotion command centre. */
@Component({
  selector: 'async-promote-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    PromoteOverviewDesktopComponent,
    PromotePageDesktopComponent,
    PromoteShareDesktopComponent,
    PromoteToolsDesktopComponent,
    RouterModule,
  ],
  templateUrl: './promote-hub.component.html',
  styleUrls: ['./promote-hub.component.scss'],
})
export class PromoteHubDesktopComponent {
  protected readonly facade = inject(PromoteFacade);

  constructor() { this.facade.ensureLoaded(); }
}
