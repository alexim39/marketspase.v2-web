import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { CompensationFacade } from '../state/compensation.facade';

/** Mobile compensation plan and simulator. */
@Component({
  selector: 'async-comp-plan-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './comp-plan.component.html',
  styleUrls: ['./comp-plan.component.scss'],
})
export class CompPlanMobileComponent {
  protected readonly facade = inject(CompensationFacade);
}
