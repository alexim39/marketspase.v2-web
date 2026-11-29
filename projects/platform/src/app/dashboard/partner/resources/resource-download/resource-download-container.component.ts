import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { PartnerInterface, PartnerService } from '../../../../_common/services/partner.service';
import { ResourceDownloadComponent } from './resource-download.component';

/** Desktop entry point for the content library. */
@Component({
  selector: 'async-resource-download-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResourceDownloadComponent],
  template: `
    @if (partner(); as partner) {
      <async-resource-download [partner]="partner" />
    }
  `,
})
export class ResourceDownloadContainerComponent {
  private readonly partnerService = inject(PartnerService);
  protected readonly partner = toSignal(
    this.partnerService.getSharedPartnerData$,
    { initialValue: null as PartnerInterface | null },
  );
}
