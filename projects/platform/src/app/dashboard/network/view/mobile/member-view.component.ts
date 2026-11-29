import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { MemberViewFacade } from '../state/member-view.facade';
import { MemberViewMobileAccountPanelsComponent } from './panels/account-panels.component';

/** Native mobile member dossier — read-only 360 view of one downline partner. */
@Component({
  selector: 'async-member-view-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DatePipe,
    DecimalPipe,
    ErrorStateComponent,
    LowerCasePipe,
    MatIconModule,
    MatMenuModule,
    MemberViewMobileAccountPanelsComponent,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './member-view.component.html',
  styleUrls: ['./member-view.component.scss'],
})
export class MemberViewMobileComponent {
  protected readonly facade = inject(MemberViewFacade);
}
