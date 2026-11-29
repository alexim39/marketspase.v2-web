import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { MentorHandoffTask } from '../../../../../core/mentor-handoff/mentor-handoff.models';
import { MentorHandoffsFacade } from '../state/mentor-handoffs.facade';

/** One selectable handoff task in the desktop onboarding queue. */
@Component({
  selector: 'async-mentor-task-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, MatIconModule],
  templateUrl: './task-row.component.html',
  styleUrls: ['./task-row.component.scss'],
})
export class MentorTaskRowComponent {
  readonly task = input.required<MentorHandoffTask>();
  readonly active = input(false);
  readonly selected = output<MentorHandoffTask>();
  protected readonly facade = inject(MentorHandoffsFacade);
}
