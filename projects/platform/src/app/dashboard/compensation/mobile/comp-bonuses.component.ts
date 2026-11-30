import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { CompensationFacade } from '../state/compensation.facade';

/** Mobile mentor-bonus list and rules. */
@Component({
  selector: 'async-comp-bonuses-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatIconModule, RouterModule],
  templateUrl: './comp-bonuses.component.html',
  styleUrls: ['./comp-bonuses.component.scss'],
})
export class CompBonusesMobileComponent {
  protected readonly facade = inject(CompensationFacade);
}
