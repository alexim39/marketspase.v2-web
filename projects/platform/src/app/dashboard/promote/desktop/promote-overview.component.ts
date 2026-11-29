import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../_common/avatar.component';
import { PromoteFacade } from '../state/promote.facade';

/** Desktop promotion overview: live page preview, readiness, leads and share strip. */
@Component({
  selector: 'async-promote-overview-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, RouterModule],
  templateUrl: './promote-overview.component.html',
  styleUrls: ['./promote-overview.component.scss'],
})
export class PromoteOverviewDesktopComponent {
  protected readonly facade = inject(PromoteFacade);

  protected readonly loop = [
    { title: 'Complete the page', caption: 'Story, offer, proof and one clear next step.' },
    { title: 'Share the link', caption: 'Status, groups, DMs and your social bio.' },
    { title: 'Capture the lead', caption: 'Every submission lands in your pipeline.' },
    { title: 'Follow up', caption: 'Reply while the conversation is warm.' },
  ];
}
