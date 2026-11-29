import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LowerCasePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { MemberViewFacade } from '../../state/member-view.facade';

/** Sticky contact, access and risk rail of the desktop member dossier. */
@Component({
  selector: 'async-member-view-aside',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, LowerCasePipe, MatIconModule],
  templateUrl: './aside.component.html',
  styleUrls: ['./aside.component.scss'],
})
export class MemberViewAsideComponent {
  protected readonly facade = inject(MemberViewFacade);
}
