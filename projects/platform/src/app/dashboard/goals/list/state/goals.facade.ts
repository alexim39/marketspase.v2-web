import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of } from 'rxjs';
import { GoalService } from '../../../../core/goals/goal.service';
import {
  CreateGoalPayload,
  GOAL_KIND_LABELS,
  Goal,
  GoalKind,
  TrendBucket,
} from '../../../../core/goals/goal.models';
import { ApiError } from '../../../../core/http/api-error';

export type GoalFilter = 'all' | 'active' | 'behind' | 'complete' | 'closed';
export type GoalTone = 'ok' | 'info' | 'bad' | 'neutral';

export interface GoalTemplate {
  kind: GoalKind;
  label: string;
  icon: string;
  target: number;
}

const UNIT_LABELS: Record<GoalKind, string> = {
  sales: 'sales volume',
  sales_orders: 'orders',
  team_volume: 'team volume',
  team_orders: 'team orders',
  active_team: 'active members',
  recruitment: 'recruits',
  team_recruitment: 'team recruits',
  conversion: 'conversions',
  new_prospects: 'new prospects',
  follow_ups: 'follow-ups',
  training: 'stamps',
};

const MONEY_KINDS = new Set<GoalKind>(['sales', 'team_volume']);
const DAY_LABEL = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' });
const DATE_LABEL = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });

const toInputDate = (d: Date): string => (
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
);
const defaultEnd = (): Date => {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return date;
};

const DEFAULT_TARGETS: Record<GoalKind, number> = {
  sales: 100000,
  sales_orders: 10,
  team_volume: 250000,
  team_orders: 25,
  active_team: 5,
  recruitment: 2,
  team_recruitment: 4,
  conversion: 10,
  new_prospects: 20,
  follow_ups: 15,
  training: 1,
};

/** Shared goal definitions, composer, filters and portfolio summaries. */
@Injectable()
export class GoalsFacade {
  private readonly goalsApi = inject(GoalService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly deletingId = signal<string | null>(null);
  readonly actingId = signal<string | null>(null);
  readonly confirmDeleteId = signal<string | null>(null);
  readonly editingId = signal<string | null>(null);
  readonly composerOpen = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  readonly goals = signal<Goal[]>([]);
  readonly trends = signal<TrendBucket[]>([]);
  readonly filter = signal<GoalFilter>('all');
  private started = false;

  readonly kindGroups: Array<{ label: string; kinds: GoalKind[] }> = [
    { label: 'Sales & revenue', kinds: ['sales', 'sales_orders', 'team_volume', 'team_orders'] },
    { label: 'Team & leadership', kinds: ['active_team', 'recruitment', 'team_recruitment'] },
    { label: 'Pipeline & prospecting', kinds: ['conversion', 'new_prospects', 'follow_ups'] },
    { label: 'Training', kinds: ['training'] },
  ];

  readonly templates: GoalTemplate[] = [
    { kind: 'sales', label: 'Sales target', icon: 'storefront', target: 100000 },
    { kind: 'new_prospects', label: 'New prospects', icon: 'person_search', target: 20 },
    { kind: 'recruitment', label: 'Direct recruits', icon: 'person_add', target: 2 },
    { kind: 'training', label: 'Training stamp', icon: 'school', target: 1 },
  ];

  readonly form = this.fb.nonNullable.group({
    title: [''],
    kind: ['sales' as GoalKind, Validators.required],
    target: [DEFAULT_TARGETS.sales, [Validators.required, Validators.min(1)]],
    startDate: [toInputDate(new Date()), Validators.required],
    endDate: [toInputDate(defaultEnd()), Validators.required],
  });

  readonly completeCount = computed(() => this.goals().filter((goal) => goal.progress.complete).length);
  readonly behindCount = computed(() => this.goals().filter((goal) => (
    goal.status !== 'closed' && !goal.progress.complete && !goal.progress.onTrack
  )).length);
  readonly closedCount = computed(() => this.goals().filter((goal) => goal.status === 'closed').length);
  readonly activeCount = computed(() => this.goals().filter((goal) => (
    goal.status !== 'closed' && !goal.progress.complete
  )).length);
  readonly onTrackCount = computed(() => this.goals().filter((goal) => (
    goal.status !== 'closed' && !goal.progress.complete && goal.progress.onTrack
  )).length);

  readonly counts = computed(() => ({
    all: this.goals().length,
    active: this.activeCount(),
    onTrack: this.onTrackCount(),
    behind: this.behindCount(),
    complete: this.completeCount(),
    closed: this.closedCount(),
  }));

  readonly filtered = computed(() => {
    const filter = this.filter();
    return this.goals().filter((goal) => {
      if (filter === 'active') return goal.status !== 'closed' && !goal.progress.complete;
      if (filter === 'behind') return goal.status !== 'closed' && !goal.progress.complete && !goal.progress.onTrack;
      if (filter === 'complete') return goal.progress.complete;
      if (filter === 'closed') return goal.status === 'closed';
      return true;
    });
  });

  readonly activeGoals = computed(() => this.goals().filter((goal) => (
    goal.status !== 'closed' && !goal.progress.complete
  )));

  readonly focusGoal = computed(() => [...this.activeGoals()]
    .sort((a, b) => a.progress.daysLeft - b.progress.daysLeft)[0] ?? null);

  readonly portfolioProgress = computed(() => {
    const open = this.goals().filter((goal) => goal.status !== 'closed');
    if (open.length === 0) return 0;
    const total = open.reduce((sum, goal) => sum + Math.min(100, Math.max(0, goal.progress.percent)), 0);
    return Math.round(total / open.length);
  });

  readonly completionRate = computed(() => (
    this.goals().length === 0 ? 0 : Math.round((this.completeCount() / this.goals().length) * 100)
  ));

  readonly trendTotal = computed(() => this.trends().reduce((sum, bucket) => sum + (Number(bucket.total) || 0), 0));
  readonly trendMax = computed(() => Math.max(1, ...this.trends().map((bucket) => Number(bucket.total) || 0)));
  readonly trendBest = computed(() => {
    const rows = this.trends();
    if (rows.length === 0) return null;
    return rows.reduce((best, bucket) => bucket.total > best.total ? bucket : best, rows[0]);
  });

  readonly deadlineLabel = computed(() => {
    const goal = this.focusGoal();
    if (!goal) return 'No active deadline';
    return `${this.dateShort(goal.endDate)} · ${this.daysLabel(goal)}`;
  });

  readonly focusTitle = computed(() => {
    const goal = this.focusGoal();
    return goal ? this.displayTitle(goal) : 'Set your next target';
  });

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.reload();
  }

  reload(silent = false): void {
    if (!silent || this.goals().length === 0) this.loading.set(true);
    this.error.set(null);
    forkJoin({
      goals: this.goalsApi.mine(),
      trends: this.goalsApi.trends().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ goals, trends }) => {
          this.goals.set(goals.data ?? []);
          this.trends.set(trends?.data?.buckets ?? []);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.loading.set(false);
        },
      });
  }

  setFilter(filter: GoalFilter): void {
    this.filter.set(filter);
    this.confirmDeleteId.set(null);
  }

  openCreate(kind?: GoalKind): void {
    this.resetForm(kind);
    this.editingId.set(null);
    this.formError.set(null);
    this.notice.set(null);
    this.confirmDeleteId.set(null);
    this.composerOpen.set(true);
  }

  openEdit(goal: Goal): void {
    this.form.reset({
      title: goal.title ?? '',
      kind: goal.kind,
      target: goal.target,
      startDate: goal.startDate.slice(0, 10),
      endDate: goal.endDate.slice(0, 10),
    });
    this.editingId.set(goal.id);
    this.composerOpen.set(true);
    this.formError.set(null);
    this.notice.set(null);
    this.confirmDeleteId.set(null);
  }

  closeComposer(): void {
    if (this.saving()) return;
    this.composerOpen.set(false);
    this.editingId.set(null);
    this.formError.set(null);
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    const value = this.form.getRawValue();
    if (value.endDate < value.startDate) {
      this.formError.set('End date must be on or after the start date.');
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const payload: CreateGoalPayload = {
      title: value.title.trim(),
      kind: value.kind,
      target: Number(value.target),
      startDate: value.startDate,
      endDate: value.endDate,
    };
    const editing = this.editingId();
    const request = editing
      ? this.goalsApi.update(editing, payload)
      : this.goalsApi.create(payload);
    request
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.composerOpen.set(false);
          this.notice.set(editing ? 'Goal updated. Progress refreshed.' : 'Goal created. Your progress now tracks automatically.');
          this.editingId.set(null);
          this.reload(true);
        },
        error: (err: ApiError) => {
          this.saving.set(false);
          this.formError.set(err.message);
        },
      });
  }

  /** Copy a goal into its next period (same length, starts the day after it ends). */
  duplicate(goal: Goal): void {
    if (this.actingId()) return;
    this.actingId.set(goal.id);
    this.error.set(null);
    const start = new Date(goal.startDate).getTime();
    const end = new Date(goal.endDate).getTime();
    const length = Math.max(86400000, end - start);
    const nextStart = new Date(end + 86400000);
    const nextEnd = new Date(end + 86400000 + length);
    this.goalsApi.create({
      title: `${goal.title || this.kindLabel(goal.kind)} — next`.slice(0, 120),
      kind: goal.kind,
      target: goal.target,
      startDate: toInputDate(nextStart),
      endDate: toInputDate(nextEnd),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.notice.set('Goal copied into its next period.');
          this.reload(true);
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  closeGoal(goal: Goal): void {
    if (this.actingId()) return;
    this.actingId.set(goal.id);
    this.error.set(null);
    this.goalsApi.update(goal.id, { status: 'closed' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.notice.set('Goal marked done and moved to closed.');
          this.reload(true);
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  celebrate(goal: Goal): void {
    if (this.actingId()) return;
    this.actingId.set(goal.id);
    this.error.set(null);
    this.notice.set(null);
    this.goalsApi.celebrate(goal.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res: any) => {
          this.actingId.set(null);
          this.notice.set(res?.data?.duplicate
            ? 'Already shared in the community.'
            : 'Shared in the community — congratulations.');
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  reopen(goal: Goal): void {
    if (this.actingId()) return;
    this.actingId.set(goal.id);
    this.error.set(null);
    this.goalsApi.update(goal.id, { status: 'active' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.notice.set('Goal reopened and tracking again.');
          this.reload(true);
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(err.message);
        },
      });
  }

  requestDelete(goal: Goal): void {
    this.confirmDeleteId.set(goal.id);
  }

  cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  remove(goal: Goal): void {
    this.deletingId.set(goal.id);
    this.goalsApi.remove(goal.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deletingId.set(null);
          this.confirmDeleteId.set(null);
          this.notice.set('Goal deleted.');
          this.goals.set(this.goals().filter((item) => item.id !== goal.id));
        },
        error: (err: ApiError) => {
          this.deletingId.set(null);
          this.confirmDeleteId.set(null);
          this.error.set(err.message);
        },
      });
  }

  clearNotice(): void {
    this.notice.set(null);
  }

  clearError(): void {
    this.error.set(null);
  }

  displayTitle(goal: Goal): string {
    return goal.title?.trim() || this.kindLabel(goal.kind);
  }

  kindLabel(kind: GoalKind): string {
    return GOAL_KIND_LABELS[kind] ?? kind;
  }

  kindIcon(kind: GoalKind): string {
    switch (kind) {
      case 'sales': return 'storefront';
      case 'sales_orders': return 'shopping_bag';
      case 'team_volume': return 'groups';
      case 'team_orders': return 'receipt_long';
      case 'active_team': return 'bolt';
      case 'recruitment': return 'person_add';
      case 'team_recruitment': return 'group_add';
      case 'conversion': return 'conversion_path';
      case 'new_prospects': return 'person_search';
      case 'follow_ups': return 'forum';
      case 'training': return 'school';
      default: return 'flag';
    }
  }

  kindHint(kind: GoalKind): string {
    switch (kind) {
      case 'sales': return 'Live personal order volume in naira.';
      case 'sales_orders': return 'Count of your own completed orders.';
      case 'team_volume': return 'Order volume across your downline.';
      case 'team_orders': return 'Orders placed anywhere in your team.';
      case 'active_team': return 'Team members with at least one order in the window.';
      case 'recruitment': return 'Partners who joined directly under you.';
      case 'team_recruitment': return 'New partners placed anywhere in your downline.';
      case 'conversion': return 'Prospects moved to Converted in your pipeline.';
      case 'new_prospects': return 'New prospects added to your pipeline.';
      case 'follow_ups': return 'Prospects with at least one logged follow-up.';
      case 'training': return 'Confirmed Orientation, Selling and Sales OS stamps.';
      default: return '';
    }
  }

  unit(kind: GoalKind): string {
    return UNIT_LABELS[kind] ?? '';
  }

  isMoney(kind: GoalKind): boolean {
    return MONEY_KINDS.has(kind);
  }

  valueLabel(kind: GoalKind, value: number | null | undefined): string {
    const number = Math.round(Number(value) || 0);
    const formatted = number.toLocaleString('en-NG', { maximumFractionDigits: 0 });
    return this.isMoney(kind) ? `₦${formatted}` : formatted;
  }

  status(goal: Goal): { label: string; tone: GoalTone } {
    if (goal.status === 'closed') return { label: 'Closed', tone: 'neutral' };
    if (goal.progress.complete) return { label: 'Complete', tone: 'ok' };
    if (goal.progress.daysLeft <= 0) return { label: 'Ended', tone: 'neutral' };
    return goal.progress.onTrack
      ? { label: 'On track', tone: 'info' }
      : { label: 'Behind pace', tone: 'bad' };
  }

  forecast(goal: Goal): { label: string; tone: GoalTone } | null {
    if (goal.status === 'closed' || goal.progress.complete) return null;
    const forecast = goal.progress.forecast;
    if (forecast.willHit && forecast.etaDate) {
      return {
        tone: 'ok',
        label: `On pace · ~${this.valueLabel(goal.kind, forecast.projected)} by ${DATE_LABEL.format(new Date(forecast.etaDate))}`,
      };
    }
    if (forecast.requiredDaily !== null) {
      return {
        tone: 'bad',
        label: `Needs ${this.valueLabel(goal.kind, forecast.requiredDaily)}/day · short ${this.valueLabel(goal.kind, forecast.shortfall)}`,
      };
    }
    return {
      tone: 'bad',
      label: `Out of time · short ${this.valueLabel(goal.kind, forecast.shortfall)}`,
    };
  }

  daysLabel(goal: Goal): string {
    if (goal.status === 'closed') return 'Closed';
    if (goal.progress.complete) return 'Target reached';
    if (goal.progress.daysLeft <= 0) return 'Window ended';
    if (goal.progress.daysLeft === 1) return '1 day left';
    return `${goal.progress.daysLeft} days left`;
  }

  dateShort(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'No date' : DAY_LABEL.format(date);
  }

  dateRange(goal: Goal): string {
    return `${this.dateMedium(goal.startDate)} – ${this.dateMedium(goal.endDate)}`;
  }

  private dateMedium(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'No date' : DATE_LABEL.format(date);
  }

  nextMove(goal: Goal): { label: string; link: string } {
    switch (goal.kind) {
      case 'recruitment':
      case 'team_recruitment':
        return { label: 'Invite & promote', link: '/dashboard/promote' };
      case 'conversion':
      case 'new_prospects':
      case 'follow_ups':
        return { label: 'Open pipeline', link: '/dashboard/prospects/pipeline' };
      case 'team_volume':
      case 'team_orders':
      case 'active_team':
        return { label: 'Open activation board', link: '/dashboard/mentorship/team/activation' };
      case 'training':
        return { label: 'Open training', link: '/dashboard/training' };
      case 'sales':
      case 'sales_orders':
      default:
        return { label: 'Open shop', link: '/dashboard/products' };
    }
  }

  trendHeight(total: number): number {
    return Math.max(4, Math.round((Number(total) || 0) / this.trendMax() * 100));
  }

  private resetForm(kind: GoalKind = 'sales'): void {
    this.form.reset({
      title: '',
      kind,
      target: DEFAULT_TARGETS[kind] ?? 100,
      startDate: toInputDate(new Date()),
      endDate: toInputDate(defaultEnd()),
    });
  }
}
