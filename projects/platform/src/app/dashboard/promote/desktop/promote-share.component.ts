import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PromoteFacade } from '../state/promote.facade';

/** Desktop share hub: links, channels, message and cadence. */
@Component({
  selector: 'async-promote-share-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './promote-share.component.html',
  styleUrls: ['./promote-share.component.scss'],
})
export class PromoteShareDesktopComponent {
  protected readonly facade = inject(PromoteFacade);
}
