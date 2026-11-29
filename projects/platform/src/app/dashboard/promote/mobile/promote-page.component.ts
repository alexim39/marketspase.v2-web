import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PromoteFacade } from '../state/promote.facade';

/** Mobile page readiness and public-page settings entry point. */
@Component({
  selector: 'async-promote-page-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './promote-page.component.html',
  styleUrls: ['./promote-page.component.scss'],
})
export class PromotePageMobileComponent {
  protected readonly facade = inject(PromoteFacade);
}
