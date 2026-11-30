import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { ProspectingGuidesDesktopComponent } from './desktop/guides.component';
import { ProspectingGuidesMobileComponent } from './mobile/guides.component';
import { ProspectingGuidesFacade } from './state/prospecting-guides.facade';

@Component({
  selector: 'async-prospecting-guides-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProspectingGuidesDesktopComponent, ProspectingGuidesMobileComponent],
  providers: [ProspectingGuidesFacade],
  template: `
    @if (device.isMobileView()) {
      <async-prospecting-guides-mobile />
    } @else {
      <async-prospecting-guides-desktop />
    }
  `,
})
export class PreapproachDownloadContainerIndexComponent {
  protected readonly device = inject(DeviceService);
}
