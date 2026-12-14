import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AnalyticsService } from '../../../../core/analytics/analytics.service';
import { DashboardOverview, TrendMetric } from '../../../../core/analytics/analytics.models';
import { LeadPipelineService } from '../../prospects/lead-pipeline/lead-pipeline.service';
import { ActivationBoard, ActivationBoardItem } from '../../prospects/lead-pipeline/lead.models';
import { ApiError, userError } from '../../../../core/http/api-error';
import { PeopleIdentityService, PersonIdentity } from '../../../../_common/services/people-identity.service';
import { PresenceStatus } from '../../../../core/presence/presence.service';

export type TeamTab = 'overview' | 'priority' | 'health' | 'grow';
export type TeamPriorityFilter = 'all' | 'action' | 'training' | 'ontrack';
export type TeamPrioritySort = 'priority' | 'newest' | 'name';
export type TeamTone = 'bad' | 'warn' | 'info' | 'ok';

export interface TeamPriorityItem extends ActivationBoardItem {
  toneLabel: string;
  toneKey: 'action' | 'training' | 'ontrack';
}

export interface TeamPriorityCounts {
  all: number;
  action: number;
  training: number;
  ontrack: number;
}

export interface TeamTrainingStats {
  total: number;
  ipo: number;
  qsg: number;
  smo: number;
  fullyTrained: number;
}

const EMPTY_TREND: TrendMetric = { current: 0, previous: 0, deltaPct: 0 };

const TAB_VALUES: TeamTab[] = ['overview', 'priority', 'health', 'grow'];
const FILTER_VALUES: TeamPriorityFilter[] = ['action', 'training', 'ontrack'];
const SORT_VALUES: TeamPrioritySort[] = ['newest', 'name'];

const toneRank = (tone: TeamTone): number => tone === 'bad' ? 0 : tone === 'warn' ? 1 : tone === 'info' ? 2 : 3;

/**
 * Shared team workspace state.
 *
 * Loads the analytics overview and activation board once, then exposes the
 * metrics, priority queue, training coverage, health and URL-backed navigation
 * used by both the native mobile and desktop views.
 */
@Injectable()
export class TeamHubFacade {
  private readonly analytics = inject(AnalyticsService);
  private readonly leads = inject(LeadPipelineService);
  private readonly people = inject(PeopleIdentityService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly overview = signal<DashboardOverview | null>(null);
  readonly activation = signal<ActivationBoard | null>(null);
  readonly identities = signal<Record<string, PersonIdentity>>({});

  readonly tab = signal<TeamTab>(this.readTabParam());
  readonly priorityFilter = signal<TeamPriorityFilter>(this.readFilterParam());
  readonly priorityQuery = signal(String(this.route.snapshot.queryParamMap.get('q') ?? ''));
  readonly prioritySort = signal<TeamPrioritySort>(this.readSortParam());

  readonly team = computed(() => this.overview()?.team ?? null);
  readonly downline = computed(() => this.team()?.downline ?? null);
  readonly totalMembers = computed(() => Number(this.downline()?.total ?? 0));
  readonly activeMembers = computed(() => Number(this.downline()?.active ?? 0));
  readonly inactiveMembers = computed(() => Number(this.downline()?.inactive ?? 0));
  readonly activationRate = computed(() => this.downline()?.activationRate ?? null);
  readonly healthScore = computed(() => this.team()?.health?.score ?? null);
  readonly recommendations = computed(() => this.team()?.health?.recommendations ?? []);
  readonly recruits = computed(() => this.team()?.recruits ?? EMPTY_TREND);
  readonly teamVolume = computed(() => this.team()?.teamVolume ?? EMPTY_TREND);
  readonly personalVolume = computed(() => this.team()?.personalVolume ?? { total: 0, orders: 0 });
  readonly conversions = computed(() => Number(this.team()?.conversions ?? 0));
  readonly goals = computed(() => this.team()?.goals ?? { total: 0, complete: 0, rate: null });
  readonly forecast = computed(() => this.team()?.forecast ?? null);

  readonly activePercent = computed(() => {
    const total = this.totalMembers();
    if (!total) return 0;
    return Math.max(0, Math.min(100, Math.round((this.activeMembers() / total) * 100)));
  });

  readonly allPriorityItems = computed<TeamPriorityItem[]>(() => {
    const items = this.activation()?.items ?? [];
    return items
      .map((item) => ({
        ...item,
        toneLabel: item.nextTone === 'bad' ? 'Action' : item.nextTone === 'warn' ? 'Training' : 'On track',
        toneKey: (item.nextTone === 'bad' ? 'action' : item.nextTone === 'warn' ? 'training' : 'ontrack') as TeamPriorityItem['toneKey'],
      }))
      .sort((a, b) => toneRank(a.nextTone) - toneRank(b.nextTone) || this.daysSince(a) - this.daysSince(b));
  });

  readonly priorityItems = computed(() => this.allPriorityItems().slice(0, 6));

  readonly priorityCounts = computed<TeamPriorityCounts>(() => {
    const items = this.allPriorityItems();
    return {
      all: items.length,
      action: items.filter((item) => item.toneKey === 'action').length,
      training: items.filter((item) => item.toneKey === 'training').length,
      ontrack: items.filter((item) => item.toneKey === 'ontrack').length,
    };
  });

  readonly filteredPriorityItems = computed<TeamPriorityItem[]>(() => {
    const filter = this.priorityFilter();
    const term = this.priorityQuery().trim().toLowerCase();
    let items = this.allPriorityItems();
    if (filter !== 'all') items = items.filter((item) => item.toneKey === filter);
    if (term) {
      items = items.filter((item) => {
        const haystack = [
          item.member?.name,
          item.member?.username,
          item.relation,
          item.nextAction,
          item.levelLabel,
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(term);
      });
    }
    const sort = this.prioritySort();
    if (sort === 'name') {
      items = [...items].sort((a, b) => this.memberName(a).localeCompare(this.memberName(b)));
    } else if (sort === 'newest') {
      items = [...items].sort((a, b) => this.daysSince(a) - this.daysSince(b));
    }
    return items;
  });

  readonly trainingStats = computed<TeamTrainingStats>(() => {
    const items = this.allPriorityItems();
    return {
      total: items.length,
      ipo: items.filter((item) => item.ipoDone).length,
      qsg: items.filter((item) => item.qsgDone).length,
      smo: items.filter((item) => item.smoDone).length,
      fullyTrained: items.filter((item) => item.ipoDone && item.qsgDone && item.smoDone).length,
    };
  });

  readonly teamHealthTone = computed<'ok' | 'warn' | 'bad'>(() => {
    const score = this.healthScore();
    if (this.priorityCounts().action > 0) return 'bad';
    if (score !== null && score < 50) return 'bad';
    if ((score !== null && score < 75) || this.priorityCounts().training > 0) return 'warn';
    return 'ok';
  });

  readonly healthHeadline = computed(() => {
    if (!this.totalMembers()) return 'Build your first team';
    const action = this.priorityCounts().action;
    if (action > 0) return `${action} member${action === 1 ? '' : 's'} need action`;
    const score = this.healthScore();
    if (score !== null && score >= 75) return 'Your team is healthy and moving';
    if (score !== null && score >= 50) return 'Your team needs a steady nudge';
    return 'Keep the coaching rhythm going';
  });

  readonly healthDetail = computed(() => {
    if (!this.totalMembers()) return 'Share your referral link or start a team to begin building your downline.';
    const action = this.priorityCounts().action;
    if (action > 0) return 'Work the action queue and check in with these members before the week ends.';
    if (this.priorityCounts().training > 0) return 'Training is the next unlock — help members finish Orientation, Selling and Sales OS.';
    return 'No urgent action right now. Keep follow-ups booked and celebrate the next activation.';
  });

  readonly activationRateDisplay = computed(() => {
    const rate = this.activationRate();
    return rate === null ? '—' : `${Math.round(rate * 100)}%`;
  });

  readonly goalRateDisplay = computed(() => {
    const rate = this.goals().rate;
    if (rate === null || rate === undefined) return 'No goals yet';
    return `${Math.round(rate * 100)}% rate`;
  });

  readonly healthScoreDisplay = computed(() => {
    const score = this.healthScore();
    return score === null ? '—' : `${Math.round(score)}`;
  });

  readonly trainingPercent = computed(() => {
    const stats = this.trainingStats();
    return stats.total ? Math.round((stats.fullyTrained / stats.total) * 100) : 0;
  });

  readonly hasActiveFilters = computed(
    () =>
      !!this.priorityQuery().trim() ||
      this.priorityFilter() !== 'all' ||
      this.prioritySort() !== 'priority',
  );

  private started = false;
  private searchSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private identityToken = 0;

  constructor() {
    effect(() => {
      const ids = this.allPriorityItems()
        .map((item) => String(item.partnerId ?? '').trim())
        .filter((id) => !!id);
      const token = ++this.identityToken;
      if (!ids.length) {
        this.identities.set({});
        return;
      }
      this.people.resolve(ids)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((map) => {
          if (token === this.identityToken) this.identities.set(map);
        });
    });

    this.destroyRef.onDestroy(() => {
      if (this.searchSyncTimer) clearTimeout(this.searchSyncTimer);
    });
  }

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      overview: this.analytics.overview(30).pipe(catchError(() => of(null))),
      activation: this.leads.activationBoard().pipe(catchError(() => of(null))),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ overview, activation }) => {
        this.overview.set(overview?.data ?? null);
        this.activation.set(activation?.data ?? null);
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  setTab(tab: TeamTab): void {
    this.tab.set(tab);
    this.syncUrl();
    this.scrollToSections();
  }

  setPriorityFilter(filter: TeamPriorityFilter): void {
    this.priorityFilter.set(filter);
    this.syncUrl();
  }

  setPrioritySort(sort: TeamPrioritySort): void {
    this.prioritySort.set(sort);
    this.syncUrl();
  }

  onPrioritySearch(value: string): void {
    this.priorityQuery.set(value);
    if (this.searchSyncTimer) clearTimeout(this.searchSyncTimer);
    this.searchSyncTimer = setTimeout(() => this.syncUrl(), 450);
  }

  clearPrioritySearch(): void {
    this.onPrioritySearch('');
  }

  clearPriorityFilters(): void {
    this.priorityFilter.set('all');
    this.priorityQuery.set('');
    this.prioritySort.set('priority');
    this.syncUrl();
  }

  openPriority(filter: TeamPriorityFilter = 'all'): void {
    this.priorityFilter.set(filter);
    this.setTab('priority');
  }

  openHealth(): void {
    this.setTab('health');
  }

  openMember(item: ActivationBoardItem): void {
    const id = String(item.partnerId ?? '').trim();
    if (id) {
      void this.router.navigate(['/dashboard/mentorship/partners/my-partners/detail', id]);
      return;
    }
    void this.router.navigateByUrl('/dashboard/mentorship/team/activation');
  }

  openActivationBoard(): void {
    void this.router.navigateByUrl('/dashboard/mentorship/team/activation');
  }

  initials(name: string | undefined): string {
    return String(name ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
      .map((part) => part[0]?.toUpperCase()).join('') || 'T';
  }

  photoOf(partnerId: string | null | undefined): string | null {
    const id = String(partnerId ?? '').trim();
    return id ? this.identities()[id]?.photo ?? null : null;
  }

  presenceOf(partnerId: string | null | undefined): PresenceStatus {
    const id = String(partnerId ?? '').trim();
    return id ? this.identities()[id]?.presence ?? null : null;
  }

  presenceLabel(partnerId: string | null | undefined): string | null {
    const presence = this.presenceOf(partnerId);
    if (presence === 'online') return 'Online now';
    if (presence === 'recent') return 'Active recently';
    return null;
  }

  memberName(item: ActivationBoardItem): string {
    return item.member?.name || item.member?.username || 'Team member';
  }

  memberHandle(item: ActivationBoardItem): string {
    return item.member?.username ? `@${item.member.username}` : 'Partner';
  }

  daysSince(item: ActivationBoardItem): number {
    if (Number.isFinite(item.daysSinceJoin)) return Number(item.daysSinceJoin);
    if (!item.joinedAt) return 0;
    const joined = new Date(item.joinedAt).getTime();
    if (Number.isNaN(joined)) return 0;
    return Math.max(0, Math.floor((Date.now() - joined) / 86_400_000));
  }

  joinedLabel(item: ActivationBoardItem): string {
    const days = this.daysSince(item);
    if (days <= 0) return 'Joined today';
    if (days === 1) return 'Joined yesterday';
    if (days < 30) return `Joined ${days}d ago`;
    if (days < 365) return `Joined ${Math.floor(days / 30)}mo ago`;
    return `Joined ${Math.floor(days / 365)}y ago`;
  }

  trainingCount(item: ActivationBoardItem): number {
    return [item.ipoDone, item.qsgDone, item.smoDone].filter(Boolean).length;
  }

  toneLabel(tone: TeamTone): string {
    if (tone === 'bad') return 'Action';
    if (tone === 'warn') return 'Training';
    return 'On track';
  }

  private readTabParam(): TeamTab {
    const value = String(this.route.snapshot.queryParamMap.get('view') ?? '').toLowerCase();
    return TAB_VALUES.includes(value as TeamTab) ? value as TeamTab : 'overview';
  }

  private readFilterParam(): TeamPriorityFilter {
    const value = String(this.route.snapshot.queryParamMap.get('priority') ?? '').toLowerCase();
    return FILTER_VALUES.includes(value as TeamPriorityFilter) ? value as TeamPriorityFilter : 'all';
  }

  private readSortParam(): TeamPrioritySort {
    const value = String(this.route.snapshot.queryParamMap.get('sort') ?? '').toLowerCase();
    return SORT_VALUES.includes(value as TeamPrioritySort) ? value as TeamPrioritySort : 'priority';
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        view: this.tab() === 'overview' ? null : this.tab(),
        priority: this.priorityFilter() === 'all' ? null : this.priorityFilter(),
        q: this.priorityQuery().trim() || null,
        sort: this.prioritySort() === 'priority' ? null : this.prioritySort(),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }).catch(() => undefined);
  }

  private scrollToSections(): void {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.getElementById('team-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}
