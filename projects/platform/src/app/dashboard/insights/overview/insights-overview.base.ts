import { DestroyRef, Directive, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AnalyticsService } from '../../../core/analytics/analytics.service';
import { ExportFormat, ExportKind, ExportService } from '../../../core/analytics/export.service';
import { ChartThemeService } from '../../../core/charts/chart-theme.service';
import type { EChartsCoreOption } from '../../../core/charts/echarts-setup';
import { ActionPriority, BenchAnalytics, DailyAction, Funnel, TeamAnalytics } from '../../../core/analytics/analytics.models';
import { ApiError } from '../../../core/http/api-error';

const PRIORITY_META: Record<ActionPriority, { label: string; color: string; text: string }> = {
  high: { label: 'Act now', color: '#ffcdd2', text: '#b71c1c' },
  medium: { label: 'Soon', color: '#ffecb3', text: '#7a5c00' },
  low: { label: 'FYI', color: '#e3f2fd', text: '#0d47a1' },
};

export interface WindowOption {
  value: number;
  label: string;
  short: string;
}

export interface BenchLevel {
  level: string;
  count: number;
  percent: number;
}

const WINDOWS: WindowOption[] = [
  { value: 7, label: 'Last 7 days', short: '7D' },
  { value: 30, label: 'Last 30 days', short: '30D' },
  { value: 90, label: 'Last 90 days', short: '90D' },
];

/**
 * Shared business-insights state for the desktop workspace and the native
 * mobile pulse. Metrics remain server-computed; this layer only shapes them.
 */
@Directive()
export abstract class InsightsOverviewBase implements OnInit {
  private readonly analytics = inject(AnalyticsService);
  private readonly exporter = inject(ExportService);
  private readonly charts = inject(ChartThemeService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal<string | null>(null);
  protected readonly exportFormat = signal<ExportFormat>('csv');
  protected readonly exportError = signal<string | null>(null);
  protected readonly days = signal(30);
  protected readonly actions = signal<DailyAction[]>([]);
  protected readonly funnel = signal<Funnel | null>(null);
  protected readonly team = signal<TeamAnalytics | null>(null);
  protected readonly goalSummary = signal<{ total: number; complete: number; behind: number } | null>(null);
  protected readonly bench = signal<BenchAnalytics | null>(null);
  protected readonly windows = WINDOWS;

  protected readonly windowLabel = computed(() => (
    this.windows.find((option) => option.value === this.days())?.label ?? 'Last 30 days'
  ));

  protected readonly healthScore = computed(() => this.team()?.health?.score ?? null);
  protected readonly healthPercent = computed(() => this.healthScore() ?? 0);
  protected readonly healthTone = computed<'ok' | 'warn' | 'danger' | 'none'>(() => {
    const score = this.healthScore();
    if (score === null) return 'none';
    return score >= 70 ? 'ok' : score >= 40 ? 'warn' : 'danger';
  });
  protected readonly healthLabel = computed(() => {
    const score = this.healthScore();
    if (score === null) return 'Not scored yet';
    return score >= 70 ? 'Strong momentum' : score >= 40 ? 'Steady — keep moving' : 'Needs attention';
  });
  protected readonly healthCopy = computed(() => {
    const score = this.healthScore();
    if (score === null) return 'Not enough team activity to score health yet.';
    return score >= 70
      ? 'Your team is active and converting. Protect the weekly rhythm.'
      : score >= 40
        ? 'A few focused actions this week will lift the score.'
        : 'Start with the highest-priority action and re-check the team rhythm.';
  });
  protected readonly healthRecommendations = computed(() => this.team()?.health?.recommendations ?? []);

  protected readonly downlineTotal = computed(() => this.team()?.downline?.total ?? 0);
  protected readonly downlineActive = computed(() => this.team()?.downline?.active ?? 0);
  protected readonly activeRate = computed(() => {
    const total = this.downlineTotal();
    return total > 0 ? Math.round((this.downlineActive() / total) * 100) : null;
  });
  protected readonly goalsComplete = computed(() => this.team()?.goals?.complete ?? this.goalSummary()?.complete ?? 0);
  protected readonly goalsTotal = computed(() => this.team()?.goals?.total ?? this.goalSummary()?.total ?? 0);
  protected readonly goalRate = computed(() => {
    const total = this.goalsTotal();
    if (total > 0) return Math.round((this.goalsComplete() / total) * 100);
    return this.team()?.goals?.rate ?? 0;
  });

  protected readonly priorityCounts = computed(() => {
    const actions = this.actions();
    return {
      high: actions.filter((action) => action.priority === 'high').length,
      medium: actions.filter((action) => action.priority === 'medium').length,
      low: actions.filter((action) => action.priority === 'low').length,
    };
  });

  protected readonly funnelMax = computed(() => (
    Math.max(1, ...(this.funnel()?.steps ?? []).map((step) => step.count))
  ));
  protected readonly funnelStages = computed(() => (
    (this.funnel()?.steps ?? []).map((step) => ({
      ...step,
      width: Math.max(step.count > 0 ? 6 : 0, Math.round((step.count / this.funnelMax()) * 100)),
    }))
  ));
  protected readonly funnelRate = computed(() => this.funnel()?.overallRate ?? null);

  protected readonly benchLevels = computed<BenchLevel[]>(() => {
    const distribution = this.bench()?.distribution ?? {};
    const total = Object.values(distribution).reduce((sum, count) => sum + Number(count || 0), 0) || 1;
    return Object.entries(distribution)
      .map(([level, count]) => ({
        level,
        count: Number(count || 0),
        percent: Math.round((Number(count || 0) / total) * 100),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  });

  protected readonly funnelChart = computed<EChartsCoreOption | null>(() => {
    const f = this.funnel();
    if (!f || f.entered <= 0) return null;
    const p = this.charts.palette();
    return {
      ...this.charts.base(),
      tooltip: {
        trigger: 'item',
        formatter: (params: { name: string; value: number | string }) => {
          const step = f.steps.find((s) => s.stage === params.name);
          const rate = step?.cumulativeRate;
          return `${params.name}: ${params.value}${rate !== null && rate !== undefined ? ` (${rate}%)` : ''}`;
        },
      },
      series: [
        {
          type: 'funnel',
          left: '8%',
          width: '84%',
          label: { show: true, position: 'inside', formatter: '{b}\n{c}', color: '#fff' },
          itemStyle: { borderColor: p.line, borderWidth: 1 },
          emphasis: { label: { fontSize: 14 } },
          data: f.steps.map((s, i) => ({
            name: s.stage,
            value: s.count,
            itemStyle: { color: p.ramp[i % p.ramp.length] },
          })),
        },
      ],
    };
  });

  protected readonly healthGauge = computed<EChartsCoreOption | null>(() => {
    const score = this.healthScore();
    if (score === null || score === undefined) return null;
    const p = this.charts.palette();
    const color = score >= 70 ? p.success : score >= 40 ? p.gold : p.error;
    return {
      ...this.charts.base(),
      series: [
        {
          type: 'gauge',
          startAngle: 180,
          endAngle: 0,
          min: 0,
          max: 100,
          radius: '100%',
          center: ['50%', '85%'],
          progress: { show: true, width: 14, itemStyle: { color } },
          axisLine: { lineStyle: { width: 14, color: [[1, p.line]] } },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          pointer: { show: false },
          anchor: { show: false },
          title: { show: true, offsetCenter: [0, '18%'], color: p.muted, fontSize: 12 },
          detail: { valueAnimation: true, offsetCenter: [0, '-12%'], color: p.text, fontSize: 30, fontWeight: 700, formatter: '{value}' },
          data: [{ value: score, name: 'Team health' }],
        },
      ],
    };
  });

  protected readonly exportKinds: Array<{ kind: ExportKind; label: string; description: string; icon: string }> = [
    { kind: 'team', label: 'Team roster', description: 'Members, rank and activation state', icon: 'groups' },
    { kind: 'pipeline', label: 'Pipeline', description: 'Prospects, stages and follow-ups', icon: 'filter_alt' },
    { kind: 'commissions', label: 'Growth commissions', description: 'Entries, rates and payout status', icon: 'payments' },
    { kind: 'community', label: 'Community stats', description: 'Posts, comments and engagement', icon: 'forum' },
  ];

  ngOnInit(): void {
    this.reload();
  }

  protected setDays(days: number): void {
    if (this.days() === days) return;
    this.days.set(days);
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.analytics
      .overview(this.days())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.actions.set(res.data?.actions?.actions ?? []);
          this.funnel.set(res.data?.funnel ?? null);
          this.team.set(res.data?.team ?? null);
          const goals = res.data?.goals;
          this.goalSummary.set(goals ? { total: goals.total, complete: goals.complete, behind: goals.behind } : null);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(err.message);
          this.loading.set(false);
        },
      });
    this.analytics
      .bench()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.bench.set(res.data ?? null),
        error: () => { /* bench is optional */ },
      });
  }

  protected priority(actionPriority: ActionPriority): { label: string; color: string; text: string } {
    return PRIORITY_META[actionPriority] ?? PRIORITY_META.low;
  }

  protected priorityClass(actionPriority: ActionPriority): string {
    if (actionPriority === 'high') return 'priority priority--high';
    if (actionPriority === 'medium') return 'priority priority--medium';
    return 'priority priority--low';
  }

  protected priorityIcon(actionPriority: ActionPriority): string {
    if (actionPriority === 'high') return 'bolt';
    if (actionPriority === 'medium') return 'schedule';
    return 'info';
  }

  protected delta(pct: number): string {
    return `${pct > 0 ? '+' : ''}${pct}%`;
  }

  protected deltaTone(pct: number): 'up' | 'down' | 'flat' {
    return pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
  }

  protected downloadKey(kind: ExportKind): string {
    return `${kind}.${this.exportFormat()}`;
  }

  protected export(kind: ExportKind): void {
    this.downloading.set(this.downloadKey(kind));
    this.exportError.set(null);
    this.exporter
      .download(kind, this.exportFormat())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.downloading.set(null),
        error: (err: ApiError) => {
          this.downloading.set(null);
          this.exportError.set(err.message);
        },
      });
  }

  protected print(): void {
    window.print();
  }
}
