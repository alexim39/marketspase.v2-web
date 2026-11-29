import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { MemberViewFacade } from '../../state/member-view.facade';

/** Wallet and account-detail panels of the mobile member dossier. */
@Component({
  selector: 'async-member-view-mobile-account-panels',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, DecimalPipe, LowerCasePipe, MatIconModule],
  templateUrl: './account-panels.component.html',
  styleUrls: ['./account-panels.component.scss'],
})
export class MemberViewMobileAccountPanelsComponent {
  protected readonly facade = inject(MemberViewFacade);
}
