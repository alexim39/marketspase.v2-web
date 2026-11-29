import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { LeadPipelineService } from '../../../../prospects/lead-pipeline/lead-pipeline.service';
import { ActivationBoardItem } from '../../../../prospects/lead-pipeline/lead.models';
import { ApiError } from '../../../../../../core/http/api-error';
import { PeopleIdentityService, PersonIdentity } from '../../../../../../_common/services/people-identity.service';
import { PresenceStatus } from '../../../../../../core/presence/presence.service';

export type ActivationTab = 'overview' | 'members' | 'playbook' | 'tools';
export type BoardFilter = 'all' | 'needs' | 'done' | 'risk';
export type BoardSort = 'priority' | 'name' | 'newest' | 'progress';

export interface ActivationTrainingStats {
  total: number;
  ipo: number;
  qsg: number;
  smo: number;
  fullyTrained: number;
  percent: number;
}

const PAGE_SIZE = 6;
const TAB_VALUES: ActivationTab[] = ['overview', 'members', 'playbook', 'tools'];
const FILTER_VALUES: BoardFilter[] = ['needs', 'done', 'risk'];
const SORT_VALUES: BoardSort[] = ['name', 'newest', 'progress'];

/**
 * Shared activation board workspace.
 *
 * Owns the board read, member search/filter/sort/paging, real identities and
 * presence, first-7-days coaching playbooks and check-in writes for both views.
 */
@Injectable()
export class ActivationBoardFacade {
  private readonly leads = inject(LeadPipelineService);
  private readonly people = inject(PeopleIdentityService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<ActivationBoardItem[]>([]);
  readonly totalMembers = signal(0);
  readonly identities = signal<Record<string, PersonIdentity>>({});

  readonly tab = signal<ActivationTab>(this.readTabParam());
  readonly query = signal(String(this.route.snapshot.queryParamMap.get('q') ?? ''));
  readonly filter = signal<BoardFilter>(this.readFilterParam());
  readonly sort = signal<BoardSort>(this.readSortParam());
  readonly page = signal(0);
  readonly checkinId = signal<string | null>(null);
  readonly checkinNote = signal('');
  readonly checkinBusy = signal(false);

  readonly filtered = computed(() => {
    const term = this.query().trim().toLowerCase();
    const filter = this.filter();
    const rows = this.items().filter((member) => {
      if (filter === 'needs' && this.isActivated(member)) return false;
      if (filter === 'done' && !this.isActivated(member)) return false;
      if (filter === 'risk' && !member.playbook?.atRisk) return false;
      if (!term) return true;
      const haystack = [
        member.member?.name,
        member.member?.username,
        member.relation,
        member.nextAction,
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(term);
    });

    const sort = this.sort();
    if (sort === 'name') {
      return [...rows].sort((a, b) => this.memberName(a).localeCompare(this.memberName(b)));
    }
    if (sort === 'newest') {
      return [...rows].sort((a, b) => this.daysSinceJoin(a) - this.daysSinceJoin(b));
    }
    if (sort === 'progress') {
      return [...rows].sort((a, b) => this.progressPct(a) - this.progressPct(b));
    }
    return rows;
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));

  readonly paged = computed(() => {
    const page = Math.min(this.page(), this.totalPages() - 1);
    return this.filtered().slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  });

  readonly needWorkCount = computed(() => this.items().filter((member) => !this.isActivated(member)).length);
  readonly completedCount = computed(() => this.items().filter((member) => this.isActivated(member)).length);
  readonly atRiskCount = computed(() => this.items().filter((member) => member.playbook?.atRisk).length);

  readonly completionRate = computed(() => {
    const total = this.items().length;
    if (!total) return 0;
    return Math.round((this.completedCount() / total) * 100);
  });

  readonly trainingStats = computed<ActivationTrainingStats>(() => {
    const rows = this.items();
    const total = rows.length;
    const ipo = rows.filter((member) => member.ipoDone).length;
    const qsg = rows.filter((member) => member.qsgDone).length;
    const smo = rows.filter((member) => member.smoDone).length;
    const fullyTrained = rows.filter((member) => this.isDone(member)).length;
    return {
      total,
      ipo,
      qsg,
      smo,
      fullyTrained,
      percent: total ? Math.round((fullyTrained / total) * 100) : 0,
    };
  });

  readonly priorityItems = computed<ActivationBoardItem[]>(() => {
    const rank = (tone: ActivationBoardItem['nextTone']): number =>
      tone === 'bad' ? 0 : tone === 'warn' ? 1 : tone === 'info' ? 2 : 3;
    return [...this.items()].sort((a, b) => {
      const risk = Number(b.playbook?.atRisk === true) - Number(a.playbook?.atRisk === true);
      if (risk !== 0) return risk;
      const tone = rank(a.nextTone) - rank(b.nextTone);
      if (tone !== 0) return tone;
      return this.daysSinceJoin(a) - this.daysSinceJoin(b);
    });
  });

  readonly checkinTotal = computed(() =>
    this.items().reduce((sum, member) => sum + (member.playbook?.checkins.count ?? 0), 0),
  );

  readonly hasActiveFilters = computed(
    () =>
      !!this.query().trim() ||
      this.filter() !== 'all' ||
      this.sort() !== 'priority',
  );

  readonly pageStart = computed(() =>
    !this.filtered().length ? 0 : Math.min(this.page(), this.totalPages() - 1) * PAGE_SIZE + 1);
  readonly pageEnd = computed(() =>
    Math.min(this.filtered().length, this.pageStart() + this.paged().length - 1));

  private started = false;
  private searchSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private identityToken = 0;

  constructor() {
    effect(() => {
      const ids = this.items()
        .map((member) => String(member.partnerId ?? '').trim())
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
    this.leads.activationBoard()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.items.set(response.data?.items ?? []);
          this.totalMembers.set(response.data?.total ?? (response.data?.items ?? []).length);
          this.page.update((page) => Math.min(page, Math.max(0, this.totalPages() - 1)));
          this.loading.set(false);
        },
        error: (error: ApiError) => {
          this.error.set(error.message);
          this.loading.set(false);
        },
      });
  }

  /* ---------------- navigation + workspace state ---------------- */

  setTab(tab: ActivationTab): void {
    this.tab.set(tab);
    this.syncUrl();
    this.scrollToSections();
  }

  openMembers(): void {
    this.setTab('members');
  }

  focusMembers(filter: BoardFilter): void {
    this.filter.set(filter);
    this.page.set(0);
    this.setTab('members');
  }

  setFilter(filter: BoardFilter): void {
    this.filter.set(filter);
    this.page.set(0);
    this.syncUrl();
  }

  setSort(sort: BoardSort): void {
    this.sort.set(sort);
    this.page.set(0);
    this.syncUrl();
  }

  onSearch(value: string): void {
    this.query.set(value);
    this.page.set(0);
    if (this.searchSyncTimer) clearTimeout(this.searchSyncTimer);
    this.searchSyncTimer = setTimeout(() => this.syncUrl(), 450);
  }

  clearSearch(): void {
    this.query.set('');
    this.filter.set('all');
    this.sort.set('priority');
    this.page.set(0);
    this.syncUrl();
  }

  goToPage(page: number): void {
    const next = Math.min(Math.max(0, page), this.totalPages() - 1);
    if (next !== this.page()) this.page.set(next);
  }

  prev(): void {
    this.goToPage(this.page() - 1);
  }

  next(): void {
    this.goToPage(this.page() + 1);
  }

  openMember(member: ActivationBoardItem): void {
    const id = String(member.partnerId ?? '').trim();
    if (!id) return;
    void this.router.navigate(['/dashboard/mentorship/partners/my-partners/detail', id]);
  }

  openTeamHub(): void {
    void this.router.navigateByUrl('/dashboard/team');
  }

  /* ---------------- member helpers ---------------- */

  memberName(member: ActivationBoardItem): string {
    return member.member?.name || member.member?.username || 'Team member';
  }

  memberHandle(member: ActivationBoardItem): string {
    return member.member?.username ? `@${member.member.username}` : 'Partner';
  }

  memberRole(member: ActivationBoardItem): string {
    return member.relation || member.levelLabel || 'Direct partner';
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

  daysSinceJoin(member: ActivationBoardItem): number {
    if (Number.isFinite(member.daysSinceJoin)) return Number(member.daysSinceJoin);
    if (!member.joinedAt) return 0;
    const joined = new Date(member.joinedAt).getTime();
    if (Number.isNaN(joined)) return 0;
    return Math.max(0, Math.floor((Date.now() - joined) / 86_400_000));
  }

  joinedLabel(member: ActivationBoardItem): string {
    const days = this.daysSinceJoin(member);
    if (days <= 0) return 'Joined today';
    if (days === 1) return 'Joined yesterday';
    if (days < 30) return `Joined ${days}d ago`;
    if (days < 365) return `Joined ${Math.floor(days / 30)}mo ago`;
    return `Joined ${Math.floor(days / 365)}y ago`;
  }

  doneCount(member: ActivationBoardItem): number {
    return [member.ipoDone, member.qsgDone, member.smoDone].filter(Boolean).length;
  }

  progressPct(member: ActivationBoardItem): number {
    return Math.round((this.doneCount(member) / 3) * 100);
  }

  isDone(member: ActivationBoardItem): boolean {
    return member.ipoDone && member.qsgDone && member.smoDone;
  }

  /** True registered/activated membership; training completion is separate. */
  isActivated(member: ActivationBoardItem): boolean {
    if (typeof member.isActivated === 'boolean') return member.isActivated;
    if (member.accountState) return member.accountState === 'partner';
    return this.isDone(member);
  }

  toneKey(tone: ActivationBoardItem['nextTone']): 'action' | 'training' | 'info' | 'ontrack' {
    if (tone === 'bad') return 'action';
    if (tone === 'warn') return 'training';
    if (tone === 'info') return 'info';
    return 'ontrack';
  }

  checkinLabel(kind: string | null): string {
    if (kind === 'welcome') return 'welcome call';
    if (kind === 'day3') return 'day 3 check-in';
    if (kind === 'day7') return 'day 7 review';
    return 'check-in';
  }

  startCheckin(member: ActivationBoardItem): void {
    this.checkinId.set(member.partnerId);
    this.checkinNote.set('');
  }

  cancelCheckin(): void {
    this.checkinId.set(null);
    this.checkinNote.set('');
    this.checkinBusy.set(false);
  }

  saveCheckin(member: ActivationBoardItem): void {
    if (this.checkinBusy()) return;
    const kind = (member.playbook?.checkins.nextKind ?? 'ad_hoc') as 'welcome' | 'day3' | 'day7' | 'ad_hoc';
    this.checkinBusy.set(true);
    this.leads.recordMentorCheckin(member.partnerId, kind, this.checkinNote())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.checkinBusy.set(false);
          this.checkinId.set(null);
          this.checkinNote.set('');
          this.reload();
        },
        error: (error: ApiError) => {
          this.checkinBusy.set(false);
          this.error.set(error.message);
        },
      });
  }

  /* ---------------- URL state ---------------- */

  private readTabParam(): ActivationTab {
    const value = String(this.route.snapshot.queryParamMap.get('view') ?? '').toLowerCase();
    return TAB_VALUES.includes(value as ActivationTab) ? value as ActivationTab : 'overview';
  }

  private readFilterParam(): BoardFilter {
    const value = String(this.route.snapshot.queryParamMap.get('filter') ?? '').toLowerCase();
    return FILTER_VALUES.includes(value as BoardFilter) ? value as BoardFilter : 'all';
  }

  private readSortParam(): BoardSort {
    const value = String(this.route.snapshot.queryParamMap.get('sort') ?? '').toLowerCase();
    return SORT_VALUES.includes(value as BoardSort) ? value as BoardSort : 'priority';
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        view: this.tab() === 'overview' ? null : this.tab(),
        filter: this.filter() === 'all' ? null : this.filter(),
        q: this.query().trim() || null,
        sort: this.sort() === 'priority' ? null : this.sort(),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }).catch(() => undefined);
  }

  private scrollToSections(): void {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      document.getElementById('activation-sections')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}
