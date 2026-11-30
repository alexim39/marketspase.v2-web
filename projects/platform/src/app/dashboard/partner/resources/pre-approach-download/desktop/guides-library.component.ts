import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';

/** Desktop guide library with open/download and local read tracking. */
@Component({
  selector: 'async-guides-library-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './guides-library.component.html',
  styleUrls: ['./guides-library.component.scss'],
})
export class GuidesLibraryDesktopComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);
}
