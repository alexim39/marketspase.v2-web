import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { LearnHubComponent } from './learn-hub.component';
import { LearnHubMobileComponent } from './mobile/learn-hub.component';
import { LearnHubFacade } from './state/learn-hub.facade';

/**
 * Device-aware Learn hub.
 *
 * The facade lives on this wrapper so desktop and mobile share one load and
 * keep the same state when the viewport crosses the mobile breakpoint.
 */
@Component({
  selector: 'async-learn-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LearnHubComponent, LearnHubMobileComponent],
  providers: [LearnHubFacade],
  template: `
    @if (device.isMobileView()) {
      <async-learn-mobile />
    } @else {
      <async-learn-hub />
    }
  `,
})
export class LearnHubIndexComponent {
  protected readonly device = inject(DeviceService);
}
