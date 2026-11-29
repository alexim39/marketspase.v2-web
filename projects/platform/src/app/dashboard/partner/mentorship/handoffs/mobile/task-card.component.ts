import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { MentorHandoffTask } from '../../../../../core/mentor-handoff/mentor-handoff.models';
import { MentorHandoffsFacade } from '../state/mentor-handoffs.facade';

/** One new-member task card in the mobile onboarding queue. */
@Component({
  selector: 'async-mentor-task-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule],
  templateUrl: './task-card.component.html',
  styleUrls: ['./task-card.component.scss'],
})
export class MentorTaskCardComponent {
  readonly task = input.required<MentorHandoffTask>();
  readonly opened = output<MentorHandoffTask>();
  protected readonly facade = inject(MentorHandoffsFacade);
}
