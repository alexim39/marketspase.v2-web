import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';

import { PartnerInterface, PartnerService } from '../../../../_common/services/partner.service';
import { Subscription } from 'rxjs';
import { ProfileMgrComponent } from './profile-mgr.component';

/**
 * @title My account — profile completion home.
 *
 * Owns the shared-partner subscription and hands identity to the profile
 * workspace. The workspace supplies its own breadcrumb, hero and section
 * navigation, so this container adds no competing page header.
 */
@Component({
  selector: 'async-profile-mgr-container',
  template: `
    @if (partner) {
      <async-profile-mgr [partner]="partner" />
    }
  `,
  imports: [ProfileMgrComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileMrgContainerComponent implements OnInit, OnDestroy {

  partner!: PartnerInterface;
  subscriptions: Subscription[] = [];

  constructor(
    private partnerService: PartnerService,
  ) { }

  ngOnInit() {
    // get current signed in user
    this.subscriptions.push(
      this.partnerService.getSharedPartnerData$.subscribe({
        next: (partner: PartnerInterface) => {
          this.partner = partner;
        }
      })
    )
  }

  ngOnDestroy() {
    // unsubscribe list
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }
}
