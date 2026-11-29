import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MemberViewFacade } from '../../state/member-view.facade';

/** Goals, wallet and account-security panels of the desktop member dossier. */
@Component({
  selector: 'async-member-view-account-panels',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatIconModule],
  templateUrl: './account-panels.component.html',
  styleUrls: ['./account-panels.component.scss'],
})
export class MemberViewAccountPanelsComponent {
  protected readonly facade = inject(MemberViewFacade);
}
