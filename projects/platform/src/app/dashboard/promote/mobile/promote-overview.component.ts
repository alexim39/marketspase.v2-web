import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../_common/avatar.component';
import { PromoteFacade } from '../state/promote.facade';

/** Mobile promotion overview: page preview, readiness, lead pulse and quick share. */
@Component({
  selector: 'async-promote-overview-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, RouterModule],
  templateUrl: './promote-overview.component.html',
  styleUrls: ['./promote-overview.component.scss'],
})
export class PromoteOverviewMobileComponent {
  protected readonly facade = inject(PromoteFacade);

  protected readonly loop = [
    { title: 'Set the page', caption: 'Story, offer, proof and one clear next step.' },
    { title: 'Share the link', caption: 'Status, groups, DMs and your bio.' },
    { title: 'Capture the lead', caption: 'Every submission lands in your pipeline.' },
    { title: 'Follow up', caption: 'A quick reply keeps the conversation alive.' },
  ];
}
