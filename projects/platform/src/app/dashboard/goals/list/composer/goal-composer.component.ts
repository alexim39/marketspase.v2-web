import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ReactiveFormsModule } from '@angular/forms';
import { GoalsFacade } from '../state/goals.facade';

/** Shared goal editor used by the mobile sheet and desktop studio. */
@Component({
  selector: 'async-goal-composer-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule],
  templateUrl: './goal-composer.component.html',
  styleUrls: ['./goal-composer.component.scss'],
})
export class GoalComposerFormComponent {
  protected readonly facade = inject(GoalsFacade);
}
