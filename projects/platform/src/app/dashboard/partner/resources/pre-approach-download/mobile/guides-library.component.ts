import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';

/** Mobile guide library with reader actions and local completion tracking. */
@Component({
  selector: 'async-guides-library-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './guides-library.component.html',
  styleUrls: ['./guides-library.component.scss'],
})
export class GuidesLibraryMobileComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);
}
