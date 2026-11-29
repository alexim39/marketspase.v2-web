import { A11yModule } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { MentorHandoffTask } from '../../../../../core/mentor-handoff/mentor-handoff.models';
import { MentorHandoffsFacade } from '../state/mentor-handoffs.facade';

/** Native bottom sheet for one new-member welcome task. */
@Component({
  selector: 'async-mentor-handoff-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [A11yModule, AvatarComponent, DatePipe, MatIconModule],
  templateUrl: './task-sheet.component.html',
  styleUrls: ['./task-sheet.component.scss'],
})
export class MentorHandoffSheetComponent {
  protected readonly facade = inject(MentorHandoffsFacade);
  readonly task = input.required<MentorHandoffTask>();
  readonly closed = output<void>();
  private readonly actionStarted = signal(false);

  private readonly closeOnNotice = effect(() => {
    if (this.actionStarted() && this.facade.notice()) {
      this.actionStarted.set(false);
      this.closed.emit();
    }
  });

  protected selectTemplate(key: string): void {
    this.facade.selectTemplate(this.task().id, key);
  }

  protected send(): void {
    this.actionStarted.set(true);
    this.facade.send(this.task());
  }

  protected markContacted(): void {
    this.actionStarted.set(true);
    this.facade.markContacted(this.task());
  }

  protected chat(): void {
    this.closed.emit();
    this.facade.chat(this.task());
  }

  protected close(): void {
    this.closed.emit();
  }
}
