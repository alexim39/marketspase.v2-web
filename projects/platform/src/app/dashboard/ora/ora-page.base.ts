import { DestroyRef, Directive, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { OraService } from '../../core/ora/ora.service';
import {
  OraAction,
  OraAnalytics,
  OraContext,
  OraPlan,
  actionPlanItems,
} from '../../core/ora/ora.models';
import { ApiError } from '../../core/http/api-error';

export interface OraRecommendation {
  title: string;
  body: string;
  link: string;
  linkLabel: string;
  icon: string;
}

export const ORA_RECOMMENDATIONS: OraRecommendation[] = [
  {
    title: 'Review today’s follow-ups',
    body: 'Overdue prospects close fastest — work the pipeline before noon.',
    link: '/dashboard/prospects/pipeline',
    linkLabel: 'Open Pipeline',
    icon: 'pending_actions',
  },
  {
    title: 'Check goal pace',
    body: 'At-risk goals need daily attention while there are still days left.',
    link: '/dashboard/goals',
    linkLabel: 'View Goals',
    icon: 'flag',
  },
  {
    title: 'See this week’s events',
    body: 'Show up, bring a prospect, and RSVP so leaders can plan.',
    link: '/dashboard/community/events',
    linkLabel: 'View Events',
    icon: 'event',
  },
  {
    title: 'Read team updates',
    body: 'Leaders who read the team outperform those who guess.',
    link: '/dashboard/team',
    linkLabel: 'Team',
    icon: 'groups',
  },
];

/**
 * Shared Ora workspace state for the desktop command centre and the native
 * mobile chat. The chat itself owns conversations; this layer owns context,
 * plan, approvals and the personal Ora journey.
 */
@Directive()
export abstract class OraPageBase implements OnInit {
  private readonly ora = inject(OraService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly context = signal<OraContext | null>(null);
  protected readonly loadingContext = signal(true);
  protected readonly stats = signal<OraAnalytics | null>(null);
  protected readonly loadingStats = signal(true);
  protected readonly pending = signal<OraAction[]>([]);
  protected readonly loadingPending = signal(true);
  protected readonly actingId = signal<string | null>(null);
  protected readonly plan = signal<OraPlan | null>(null);
  protected readonly loadingPlan = signal(true);
  protected readonly planItems = actionPlanItems;
  protected readonly recommendations = ORA_RECOMMENDATIONS;
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.reloadWorkspace();
  }

  protected reloadWorkspace(): void {
    this.loadContext();
    this.loadPlan();
    this.loadPending();
    this.loadStats();
  }

  protected approve(action: OraAction): void {
    if (!action.id || this.actingId()) return;
    this.actingId.set(action.id);
    this.ora
      .approveAction(action.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pending.update((rows) => rows.filter((row) => row.id !== action.id));
          if (action.type === 'save_daily_plan') this.loadPlan();
          this.actingId.set(null);
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.actingId.set(null);
        },
      });
  }

  protected skip(action: OraAction): void {
    if (!action.id || this.actingId()) return;
    this.actingId.set(action.id);
    this.ora
      .skipAction(action.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.pending.update((rows) => rows.filter((row) => row.id !== action.id));
          this.actingId.set(null);
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.actingId.set(null);
        },
      });
  }

  protected topicWidth(count: number, total: number): number {
    return total > 0 ? Math.max(4, Math.round((count / total) * 100)) : 0;
  }

  private loadContext(): void {
    this.loadingContext.set(true);
    this.ora
      .context()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.context.set(res.data ?? null);
          this.loadingContext.set(false);
        },
        error: () => this.loadingContext.set(false),
      });
  }

  private loadPlan(): void {
    this.loadingPlan.set(true);
    this.ora
      .plan()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.plan.set(res.data ?? null);
          this.loadingPlan.set(false);
        },
        error: () => this.loadingPlan.set(false),
      });
  }

  private loadPending(): void {
    this.loadingPending.set(true);
    this.ora
      .pendingActions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.pending.set(res.data ?? []);
          this.loadingPending.set(false);
        },
        error: () => {
          this.pending.set([]);
          this.loadingPending.set(false);
        },
      });
  }

  private loadStats(): void {
    this.loadingStats.set(true);
    this.ora
      .analytics()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.stats.set(res.data ?? null);
          this.loadingStats.set(false);
        },
        error: () => this.loadingStats.set(false),
      });
  }
}
