import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { PartnerInterface, PartnerService } from '../../../../../_common/services/partner.service';
import { MobileResourceLibraryComponent } from './resource-library.component';

/** Mobile entry point for the content library. */
@Component({
  selector: 'async-resource-library-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MobileResourceLibraryComponent],
  template: `
    @if (partner(); as partner) {
      <async-mobile-resource-library [partner]="partner" />
    }
  `,
  styles: [`:host { display: block; min-width: 0; overflow-x: clip; }`],
})
export class ResourceDownloadContainerMobileComponent {
  private readonly partnerService = inject(PartnerService);
  protected readonly partner = toSignal(
    this.partnerService.getSharedPartnerData$,
    { initialValue: null as PartnerInterface | null },
  );
}
