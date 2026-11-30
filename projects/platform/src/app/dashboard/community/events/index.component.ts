import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { CommunityEventsDesktopComponent } from './desktop/events.component';
import { CommunityEventsMobileComponent } from './mobile/events.component';
import { CommunityEventsFacade } from './state/events.facade';

@Component({
  selector: 'async-community-events-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommunityEventsDesktopComponent, CommunityEventsMobileComponent],
  providers: [CommunityEventsFacade],
  template: `
    @if (device.isMobileView()) {
      <async-community-events-mobile />
    } @else {
      <async-community-events-desktop />
    }
  `,
})
export class CommunityEventsIndexComponent {
  protected readonly device = inject(DeviceService);
}
