import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PromoteFacade } from '../state/promote.facade';

/** Desktop page readiness and public-page settings view. */
@Component({
  selector: 'async-promote-page-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './promote-page.component.html',
  styleUrls: ['./promote-page.component.scss'],
})
export class PromotePageDesktopComponent {
  protected readonly facade = inject(PromoteFacade);
}
