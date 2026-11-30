import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { CompensationFacade } from '../state/compensation.facade';

/** Desktop plan, simulator, level ladder and rank journey. */
@Component({
  selector: 'async-comp-plan-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './comp-plan.component.html',
  styleUrls: ['./comp-plan.component.scss'],
})
export class CompPlanDesktopComponent {
  protected readonly facade = inject(CompensationFacade);
}
