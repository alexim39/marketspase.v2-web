import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { PromoteHubDesktopComponent } from './desktop/promote-hub.component';
import { PromoteHubMobileComponent } from './mobile/promote-hub.component';
import { PromoteFacade } from './state/promote.facade';

@Component({
  selector: 'async-promote-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PromoteHubDesktopComponent, PromoteHubMobileComponent],
  providers: [PromoteFacade],
  template: `
    @if (device.isMobileView()) {
      <async-promote-mobile />
    } @else {
      <async-promote-desktop />
    }
  `,
})
export class PromoteHubIndexComponent {
  protected readonly device = inject(DeviceService);
}
