import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import { PromoteFacade } from '../state/promote.facade';
import { PromoteOverviewMobileComponent } from './promote-overview.component';
import { PromotePageMobileComponent } from './promote-page.component';
import { PromoteShareMobileComponent } from './promote-share.component';
import { PromoteToolsMobileComponent } from './promote-tools.component';

/** Native mobile lead-promotion workspace. */
@Component({
  selector: 'async-promote-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    ErrorStateComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    PromoteOverviewMobileComponent,
    PromotePageMobileComponent,
    PromoteShareMobileComponent,
    PromoteToolsMobileComponent,
    RouterModule,
  ],
  templateUrl: './promote-hub.component.html',
  styleUrls: ['./promote-hub.component.scss'],
})
export class PromoteHubMobileComponent {
  protected readonly facade = inject(PromoteFacade);

  constructor() { this.facade.ensureLoaded(); }
}
