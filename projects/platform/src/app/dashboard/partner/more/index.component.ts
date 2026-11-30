import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { MoreHubDesktopComponent } from './desktop/more-hub.component';
import { MoreHubMobileComponent } from './mobile/more-hub.component';
import { MoreFacade } from './state/more.facade';

@Component({
  selector: 'async-more-hub-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoreHubDesktopComponent, MoreHubMobileComponent],
  providers: [MoreFacade],
  template: `
    @if (device.isMobileView()) {
      <async-more-hub-mobile />
    } @else {
      <async-more-hub-desktop />
    }
  `,
})
export class MoreHubIndexComponent {
  protected readonly device = inject(DeviceService);
}
