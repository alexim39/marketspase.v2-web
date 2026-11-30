import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { HelpDialogComponent } from '../../../../_common/help-dialog.component';
import { Goal } from '../../../../core/goals/goal.models';
import { Certificate } from '../../../../core/training/training.models';
import { LEARN_HELP_HTML } from '../learn-help';
import { LearnHubFacade } from '../state/learn-hub.facade';
import { LearnCourseCardComponent } from './course-card.component';
import { LearnGoalCardComponent } from './goal-card.component';
import { WeeklyVideoCardComponent } from './weekly-video-card.component';

interface Shortcut {
  label: string;
  icon: string;
  link: string;
}

/** Native mobile learning home. */
@Component({
  selector: 'async-learn-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ErrorStateComponent,
    LearnCourseCardComponent,
    LearnGoalCardComponent,
    MatIconModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
    WeeklyVideoCardComponent,
  ],
  templateUrl: './learn-hub.component.html',
  styleUrls: ['./learn-hub.component.scss'],
})
export class LearnHubMobileComponent implements OnInit {
  protected readonly facade = inject(LearnHubFacade);
  private readonly dialog = inject(MatDialog);

  protected readonly shortcuts: Shortcut[] = [
    { label: 'Academy dashboard', icon: 'school', link: '/dashboard/training' },
    { label: 'Courses & bookmarks', icon: 'menu_book', link: '/dashboard/training/courses' },
    { label: 'Tutorials', icon: 'smart_display', link: '/dashboard/training/tutorials' },
    { label: 'Analytics', icon: 'insights', link: '/dashboard/training/analytics' },
    { label: 'Goals', icon: 'flag', link: '/dashboard/goals' },
    { label: 'Weekly briefing', icon: 'local_fire_department', link: '/dashboard/learn/video-of-the-week' },
  ];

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

  protected nextCourseLink(): string | (string | number)[] {
    const course = this.facade.nextCourse();
    return course ? ['/dashboard/training/courses', course.id] : '/dashboard/training/courses';
  }

  protected goalDays(goal: Goal): string {
    return this.facade.goalDaysLabel(goal);
  }

  protected downloadCertificate(cert: Certificate): void {
    this.facade.downloadCertificate(cert);
  }
}
