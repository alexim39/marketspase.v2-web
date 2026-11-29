import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { MemberViewFacade } from '../state/member-view.facade';
import { MemberViewAccountPanelsComponent } from './panels/account-panels.component';
import { MemberViewAsideComponent } from './panels/aside.component';

/** Native desktop member dossier — read-only 360 view of one downline partner. */
@Component({
  selector: 'async-member-view-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DatePipe,
    DecimalPipe,
    ErrorStateComponent,
    LowerCasePipe,
    MatIconModule,
    MemberViewAccountPanelsComponent,
    MemberViewAsideComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './member-view.component.html',
  styleUrls: ['./member-view.component.scss'],
})
export class MemberViewDesktopComponent {
  protected readonly facade = inject(MemberViewFacade);
}
