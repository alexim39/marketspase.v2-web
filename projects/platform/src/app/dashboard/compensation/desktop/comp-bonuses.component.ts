import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { CompensationFacade } from '../state/compensation.facade';

/** Desktop mentor-bonus list, statuses and plan rules. */
@Component({
  selector: 'async-comp-bonuses-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatIconModule, RouterModule],
  templateUrl: './comp-bonuses.component.html',
  styleUrls: ['./comp-bonuses.component.scss'],
})
export class CompBonusesDesktopComponent {
  protected readonly facade = inject(CompensationFacade);
}
