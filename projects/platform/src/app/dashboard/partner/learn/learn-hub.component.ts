import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { HelpDialogComponent } from '../../../_common/help-dialog.component';
import { Goal } from '../../../core/goals/goal.models';
import { CourseSummary } from '../../../core/training/training.models';
import { LEARN_HELP_HTML } from './learn-help';
import { LearnHubFacade } from './state/learn-hub.facade';

/** Desktop Learn workspace — shared state, desktop presentation. */
@Component({
  selector: 'async-learn-hub',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './learn-hub.component.html',
  styleUrls: ['./learn-hub.component.scss'],
})
export class LearnHubComponent implements OnInit {
  protected readonly facade = inject(LearnHubFacade);
  private readonly dialog = inject(MatDialog);

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected refresh(): void {
    this.facade.reload();
  }

  protected showHelp(): void {
    this.dialog.open(HelpDialogComponent, {
      maxWidth: '94vw',
      data: { help: LEARN_HELP_HTML },
    });
  }

  protected ringStyle(percent: number): string {
    const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    return `conic-gradient(var(--ms-primary) ${value * 3.6}deg, color-mix(in srgb, var(--ms-text-muted) 16%, var(--ms-surface)) 0deg)`;
  }

  protected courseCta(course: CourseSummary): string {
    if (course.certified || course.percent >= 100) return 'Review';
    if (course.percent > 0) return 'Resume';
    return 'Start';
  }

  protected courseLink(course: CourseSummary): (string | number)[] {
    return ['/dashboard/training/courses', course.id];
  }

  protected goalDays(goal: Goal): string {
    return this.facade.goalDaysLabel(goal);
  }

  protected weeklyDuration(seconds: number): string {
    const value = Math.max(0, Math.round(Number(seconds) || 0));
    if (value <= 0) return '';
    return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
  }

  protected hideImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }
}
