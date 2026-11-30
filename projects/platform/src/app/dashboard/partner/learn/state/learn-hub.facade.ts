import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  APP_RANKS,
  AppRank,
  Journey,
  TRAINING_TRACK,
  appRankIndex,
} from '../../../../core/progression/progression.models';
import { ProgressionService } from '../../../../core/progression/progression.service';
import { GOAL_KIND_LABELS, Goal } from '../../../../core/goals/goal.models';
import { GoalService } from '../../../../core/goals/goal.service';
import {
  Certificate,
  CourseSummary,
} from '../../../../core/training/training.models';
import { TrainingService } from '../../../../core/training/training.service';
import { downloadCert } from '../../../../core/training/cert';
import { CurrentWeeklyVideo } from '../../../../core/weekly-video/weekly-video.models';
import { WeeklyVideoService } from '../../../../core/weekly-video/weekly-video.service';
import { userError } from '../../../../core/http/api-error';

/**
 * Shared Learn-hub state.
 *
 * Provided by the device-aware route wrapper so desktop and mobile read the
 * exact same signals. `ensureLoaded()` is idempotent, so crossing the mobile
 * breakpoint swaps only the view and never repeats the requests.
 */
@Injectable()
export class LearnHubFacade {
  private readonly progression = inject(ProgressionService);
  private readonly auth = inject(AuthService);
  private readonly goalsSvc = inject(GoalService);
  private readonly training = inject(TrainingService);
  private readonly weeklyVideos = inject(WeeklyVideoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly loadedOnce = signal(false);
  readonly error = signal<string | null>(null);
  readonly lastUpdated = signal<Date | null>(null);

  readonly journey = signal<Journey | null>(null);
  readonly goals = signal<Goal[]>([]);
  readonly courses = signal<CourseSummary[]>([]);
  readonly certificates = signal<Certificate[]>([]);
  readonly weeklyVideo = signal<CurrentWeeklyVideo | null>(null);

  readonly ranks = APP_RANKS;

  readonly currentRank = computed<AppRank>(() => (
    ((this.journey()?.levelLabel ?? this.auth.currentUser()?.commissionRank) as AppRank | undefined) ?? 'Partner'
  ));
  readonly currentRankIndex = computed(() => appRankIndex(this.currentRank()));
  readonly nextRank = computed(() => {
    const label = this.journey()?.nextLabel as AppRank | null | undefined;
    if (label) return APP_RANKS.find((rank) => rank.rank === label) ?? null;
    return APP_RANKS[this.currentRankIndex() + 1] ?? null;
  });
  readonly rankPercent = computed(() => {
    const percent = this.journey()?.percent;
    if (typeof percent === 'number' && Number.isFinite(percent)) {
      return Math.max(0, Math.min(100, Math.round(percent)));
    }
    return Math.round((this.currentRankIndex() / (APP_RANKS.length - 1)) * 100);
  });
  readonly nextSteps = computed<string[]>(() => {
    const journey = this.journey();
    if (journey) return (journey.missing ?? []).map((item) => item.label).slice(0, 4);
    return this.nextRank()?.criteria.slice(0, 4) ?? [];
  });
  readonly forecastLabel = computed(() => this.journey()?.forecast?.label ?? '');

  readonly coreTrainingCount = computed(() => {
    const miles = (this.journey()?.milestones ?? {}) as Record<string, { done?: boolean }>;
    return TRAINING_TRACK.filter((step) => miles?.[step.key]?.done === true).length;
  });

  readonly coursesInProgress = computed(() => (
    this.courses().filter((course) => course.percent > 0 && course.percent < 100).length
  ));  readonly certifiedCourses = computed(() => (
    this.courses().filter((course) => course.certified).length
  ));
  readonly lessonsDone = computed(() => (
    this.courses().reduce((total, course) => total + course.done, 0)
  ));
  readonly overallCoursePercent = computed(() => {
    const courses = this.courses();
    if (courses.length === 0) return 0;
    return Math.round(courses.reduce((total, course) => total + course.percent, 0) / courses.length);
  });

  readonly continueCourses = computed<CourseSummary[]>(() => {
    const rank = (course: CourseSummary): number => (
      course.percent > 0 && course.percent < 100 ? 0 : course.percent >= 100 ? 2 : 1
    );
    return [...this.courses()]
      .sort((a, b) => rank(a) - rank(b) || b.percent - a.percent)
      .slice(0, 4);
  });
  readonly nextCourse = computed<CourseSummary | null>(() => (
    this.continueCourses()[0] ?? this.courses()[0] ?? null
  ));

  readonly activeGoals = computed(() => (
    this.goals()
      .filter((goal) => goal.status !== 'closed' && !goal.progress?.complete)
      .slice(0, 4)
  ));
  readonly goalsOnTrack = computed(() => (
    this.activeGoals().filter((goal) => goal.progress?.onTrack).length
  ));

  readonly recentCertificates = computed(() => (
    [...this.certificates()]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 4)
  ));

  readonly weeklyStreak = computed(() => this.weeklyVideo()?.engagement.currentStreak ?? 0);
  readonly weeklyBestStreak = computed(() => this.weeklyVideo()?.engagement.bestStreak ?? 0);
  readonly weeklyCompletionRate = computed(() => (
    Math.max(0, Math.min(100, Math.round(this.weeklyVideo()?.engagement.completionRate ?? 0)))
  ));
  readonly weeklyStatus = computed(() => {
    const weekly = this.weeklyVideo();
    if (!weekly?.video) return 'No briefing published';
    if (weekly.progress?.completed) return weekly.reflection ? 'Week complete' : 'Reflection pending';
    if (weekly.progress && weekly.progress.percent > 0) return `${weekly.progress.percent}% watched`;
    return 'Latest briefing';
  });
  readonly weeklyCta = computed(() => {
    const weekly = this.weeklyVideo();
    if (!weekly?.video) return 'Open the academy';
    if (weekly.progress?.completed) return weekly.reflection ? 'View briefing' : 'Write reflection';
    if (weekly.progress && weekly.progress.percent > 0) return 'Continue watching';
    return 'Watch now';
  });

  readonly hasData = computed(() => (
    !!this.journey()
    || this.courses().length > 0
    || this.goals().length > 0
    || !!this.weeklyVideo()
  ));
  readonly initialLoading = computed(() => this.loading() && !this.loadedOnce());

  private started = false;

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.load(false);
  }

  reload(): void {
    if (this.loading() || this.refreshing()) return;
    this.load(true);
  }

  kindLabel(goal: Goal): string {
    return GOAL_KIND_LABELS[goal.kind] ?? 'Goal';
  }

  goalDaysLabel(goal: Goal): string {
    const days = goal.progress?.daysLeft ?? 0;
    if (days > 0) return `${days} day${days === 1 ? '' : 's'} left`;
    if (days === 0) return 'Last day';
    return `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`;
  }

  trackLabel(course: CourseSummary): string {
    return course.milestone ? `${course.milestone.toUpperCase()} track` : 'Elective';
  }

  formatMinutes(minutes: number): string {
    const value = Math.max(0, Math.round(Number(minutes) || 0));
    if (value >= 60) {
      const hours = Math.floor(value / 60);
      const rest = value % 60;
      return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
    }
    return value > 0 ? `${value} min` : '';
  }

  downloadCertificate(cert: Certificate): void {
    const user = this.auth.currentUser();
    const name = [user?.name, user?.surname].filter(Boolean).join(' ') || user?.username || 'Partner';
    downloadCert(cert, name);
  }

  private load(isRefresh: boolean): void {
    if (isRefresh) this.refreshing.set(true);
    else this.loading.set(true);
    this.error.set(null);

    forkJoin({
      journey: this.progression.mine().pipe(catchError(() => of(null))),
      goals: this.goalsSvc.mine().pipe(catchError(() => of(null))),
      courses: this.training.courses().pipe(
        catchError((error) => {
          this.error.set(userError(error));
          return of(null);
        }),
      ),
      weekly: this.weeklyVideos.current().pipe(catchError(() => of(null))),
      certificates: this.training.certificates().pipe(catchError(() => of(null))),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.loading.set(false);
        this.refreshing.set(false);
        this.loadedOnce.set(true);
        this.lastUpdated.set(new Date());
      }),
    ).subscribe({
      next: ({ journey, goals, courses, weekly, certificates }) => {
        this.journey.set(journey?.data ?? null);
        this.goals.set(goals?.data ?? []);
        this.courses.set(courses?.data ?? []);
        this.weeklyVideo.set(weekly?.data ?? null);
        this.certificates.set(certificates?.data ?? []);
      },
      error: (error) => this.error.set(userError(error)),
    });
  }
}
