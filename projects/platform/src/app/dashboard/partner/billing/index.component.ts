import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BillingContainerComponent } from './billing-container.component';

/**
 * Route entry point.
 *
 * The container chooses the desktop or mobile view from DeviceService, so the
 * route does not need to know which presentation is active.
 */
@Component({
  selector: 'async-billing-index',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [BillingContainerComponent],
  template: `<async-billing-container />`,
})
export class BillingContainerIndexComponent {}
