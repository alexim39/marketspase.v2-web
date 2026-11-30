import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { WeeklyVideoDesktopComponent } from './desktop/weekly-video.component';
import { WeeklyVideoMobileComponent } from './mobile/weekly-video.component';
import { WeeklyVideoFacade } from './state/weekly-video.facade';

@Component({
  selector: 'async-weekly-video-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WeeklyVideoDesktopComponent, WeeklyVideoMobileComponent],
  providers: [WeeklyVideoFacade],
  template: `
    @if (device.isMobileView()) {
      <async-weekly-video-mobile />
    } @else {
      <async-weekly-video-desktop />
    }
  `,
})
export class WeeklyVideoIndexComponent {
  protected readonly device = inject(DeviceService);
}
