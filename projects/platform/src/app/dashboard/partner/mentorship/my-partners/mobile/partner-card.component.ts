import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { PartnerInterface } from '../../../../../_common/services/partner.service';
import { MyPartnersFacade } from '../state/my-partners.facade';

/** One direct partner card for the native mobile partner directory. */
@Component({
  selector: 'async-partner-card-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, MatIconModule, RouterModule],
  templateUrl: './partner-card.component.html',
  styleUrls: ['./partner-card.component.scss'],
})
export class PartnerCardMobileComponent {
  readonly partner = input.required<PartnerInterface>();
  protected readonly facade = inject(MyPartnersFacade);
}
