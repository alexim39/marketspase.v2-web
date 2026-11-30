import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { PartnerInterface, PartnerService } from '../../../../../_common/services/partner.service';
import { LandingPageSettingMobileComponent } from './Landing-page.component';
import { LandingPageService } from '../landing-page.service';

/** Mobile container for the public personal lead-page setup. */
@Component({
  selector: 'async-landing-page-settings-mobile',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [LandingPageSettingMobileComponent],
  providers: [LandingPageService],
  template: `
    @if (partner) {
      <async-landing-page-setting-mobile [partner]="partner" />
    }
  `,
})
export class LandingPageSettingContainerMobileComponent implements OnInit, OnDestroy {
  protected partner!: PartnerInterface;
  private subscriptions: Subscription[] = [];

  constructor(private readonly partnerService: PartnerService) {}

  ngOnInit(): void {
    this.subscriptions.push(
      this.partnerService.getSharedPartnerData$.subscribe({
        next: (partner: PartnerInterface) => { this.partner = partner; },
      }),
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach((subscription) => subscription.unsubscribe());
  }
}
