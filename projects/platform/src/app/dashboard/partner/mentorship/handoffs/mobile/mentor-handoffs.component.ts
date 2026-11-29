import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { MentorHandoffTask } from '../../../../../core/mentor-handoff/mentor-handoff.models';
import { MentorHandoffsFacade } from '../state/mentor-handoffs.facade';
import { MentorHandoffSheetComponent } from './task-sheet.component';
import { MentorTaskCardComponent } from './task-card.component';

/** Native mobile new-member onboarding queue. */
@Component({
  selector: 'async-mentor-handoffs-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ErrorStateComponent,
    MatIconModule,
    MatMenuModule,
    MentorHandoffSheetComponent,
    MentorTaskCardComponent,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './mentor-handoffs.component.html',
  styleUrls: ['./mentor-handoffs.component.scss'],
})
export class MentorHandoffsMobileComponent {
  protected readonly facade = inject(MentorHandoffsFacade);
  protected readonly activeTask = signal<MentorHandoffTask | null>(null);

  constructor() {
    this.facade.ensureLoaded();
  }

  protected load(): void {
    this.facade.load();
  }

  protected loadMore(): void {
    this.facade.loadMore();
  }

  protected setFilter(value: '' | 'pending' | 'contacted'): void {
    this.facade.setFilter(value);
  }

  protected openTask(task: MentorHandoffTask): void {
    this.facade.notice.set(null);
    this.facade.error.set(null);
    if (task.templateKey && !this.facade.selectedTemplate(task.id)) {
      this.facade.selectTemplate(task.id, task.templateKey);
    }
    this.activeTask.set(task);
  }

  protected closeTask(): void {
    this.activeTask.set(null);
  }
}
