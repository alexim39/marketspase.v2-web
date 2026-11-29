import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { MentorHandoffTask } from '../../../../../core/mentor-handoff/mentor-handoff.models';
import { MentorHandoffsFacade } from '../state/mentor-handoffs.facade';
import { MentorTaskDetailComponent } from './task-detail.component';
import { MentorTaskRowComponent } from './task-row.component';

/** Native desktop new-member onboarding queue. */
@Component({
  selector: 'async-mentor-handoffs-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ErrorStateComponent,
    MatIconModule,
    MentorTaskDetailComponent,
    MentorTaskRowComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './mentor-handoffs.component.html',
  styleUrls: ['./mentor-handoffs.component.scss'],
})
export class MentorHandoffsDesktopComponent {
  protected readonly facade = inject(MentorHandoffsFacade);
  protected readonly selectedTask = signal<MentorHandoffTask | null>(null);
  protected readonly search = signal('');

  protected readonly filteredTasks = computed(() => {
    const query = this.search().trim().toLowerCase();
    if (!query) return this.facade.tasks();
    return this.facade.tasks().filter((task) => {
      const member = task.member;
      const hay = `${member?.name ?? ''} ${member?.username ?? ''} ${task.source} ${task.preferenceLabel}`.toLowerCase();
      return hay.includes(query);
    });
  });
  protected readonly hasFilters = computed(() => !!this.search().trim() || !!this.facade.statusFilter());

  private readonly closeOnNotice = effect(() => {
    if (this.facade.notice() && this.selectedTask()) {
      this.selectedTask.set(null);
    }
  });

  constructor() {
    this.facade.ensureLoaded();
  }

  protected load(): void {
    this.selectedTask.set(null);
    this.facade.load();
  }

  protected loadMore(): void {
    this.facade.loadMore();
  }

  protected setFilter(value: '' | 'pending' | 'contacted'): void {
    this.selectedTask.set(null);
    this.facade.setFilter(value);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.selectedTask.set(null);
  }

  protected clearSearch(): void {
    this.search.set('');
  }

  protected clearFilters(): void {
    this.search.set('');
    this.selectedTask.set(null);
    this.facade.resetFilters();
  }

  protected openTask(task: MentorHandoffTask): void {
    this.facade.notice.set(null);
    this.facade.error.set(null);
    if (task.templateKey && !this.facade.selectedTemplate(task.id)) {
      this.facade.selectTemplate(task.id, task.templateKey);
    }
    this.selectedTask.set(task);
  }

  protected closeTask(): void {
    this.selectedTask.set(null);
  }
}
