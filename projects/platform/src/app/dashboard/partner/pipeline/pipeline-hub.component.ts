import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiError, userError } from '../../../core/http/api-error';
import { PeopleIdentityService, PersonIdentity } from '../../../_common/services/people-identity.service';
import { AvatarComponent } from '../../../_common/avatar.component';
import { LeadPipelineService } from '../prospects/lead-pipeline/lead-pipeline.service';
import {
  ProspectDetail,
  ProspectLead,
  ProspectStage,
  ReminderEntry,
  RemindersData,
  STAGE_ORDER,
} from '../prospects/lead-pipeline/lead.models';
import {
  PipelineInspectorComponent,
  type PipelineInspectorReminder,
} from './pipeline-inspector.component';
import { PipelineInsightsComponent } from './pipeline-insights.component';

type QueueView = 'prospects' | 'followups';
type FollowBucket = 'overdue' | 'today' | 'upcoming';
type FollowFilter = 'due' | FollowBucket;
type StageFilter = 'all' | ProspectStage;

type FollowRow = {
  entry: ReminderEntry;
  bucket: FollowBucket;
};

type StageRow = {
  stage: ProspectStage;
  count: number;
  percent: number;
  tone: string;
};

type ProspectRow = {
  lead: ProspectLead;
  name: string;
  initials: string;
  stage: ProspectStage;
  stageLabel: string;
  stageTone: string;
  phone: string;
  source: string;
  priorityHigh: boolean;
  reminder: PipelineInspectorReminder | null;
};

const STAGES: ProspectStage[] = [...STAGE_ORDER, 'Closed'];

/**
 * Desktop pipeline desk.
 *
 * A daily prospect queue, follow-up buckets, a live lead inspector,
 * interactive stage health and quick paths into the wider pipeline tools.
 */
@Component({
  selector: 'async-pipeline-hub',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatButtonModule,
    MatIconModule,
    RouterModule,
    PageSkeletonComponent,
    PipelineInspectorComponent,
    PipelineInsightsComponent,
    AvatarComponent,
  ],
  templateUrl: './pipeline-hub.component.html',
  styleUrls: ['./pipeline-hub.component.scss'],
})
export class PipelineHubComponent implements OnInit {
  private readonly leads = inject(LeadPipelineService);
  private readonly auth = inject(AuthService);
  private readonly people = inject(PeopleIdentityService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly queuePane = viewChild<ElementRef<HTMLElement>>('queuePane');
  private readonly inspectorPane = viewChild<ElementRef<HTMLElement>>('inspectorPane');

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly reminders = signal<RemindersData | null>(null);
  protected readonly prospects = signal<ProspectLead[]>([]);
  protected readonly prospectTotal = signal(0);
  protected readonly remindersUnavailable = signal(false);
  protected readonly prospectsUnavailable = signal(false);

  protected readonly view = signal<QueueView>('prospects');
  protected readonly followFilter = signal<FollowFilter>('due');
  protected readonly stageFilter = signal<StageFilter>('all');
  protected readonly query = signal('');
  protected readonly narrow = signal(false);

  protected readonly selectedId = signal<string | null>(null);
  protected readonly selectedDetail = signal<ProspectDetail | null>(null);
  protected readonly selectedDetailLoading = signal(false);
  protected readonly selectedDetailError = signal<string | null>(null);
  protected readonly identities = signal<Record<string, PersonIdentity>>({});

  private media: MediaQueryList | null = null;
  private mediaListener: ((event: MediaQueryListEvent) => void) | null = null;
  private detailToken = 0;

  protected readonly hasData = computed(() => (
    this.prospects().length > 0 || this.reminders() !== null
  ));

  protected readonly metricsReady = computed(() => (
    this.hasData() || (!this.loading() && !this.error())
  ));

  protected readonly overdueCount = computed(() => this.reminders()?.overdue.length ?? 0);
  protected readonly todayCount = computed(() => this.reminders()?.today.length ?? 0);
  protected readonly upcomingCount = computed(() => this.reminders()?.upcoming.length ?? 0);

  protected readonly openLeadCount = computed(() => (
    this.prospects().filter((lead) => {
      const stage = this.stageOf(lead);
      return stage !== 'Converted' && stage !== 'Closed';
    }).length
  ));

  protected readonly convertedCount = computed(() => (
    this.prospects().filter((lead) => this.stageOf(lead) === 'Converted').length
  ));

  protected readonly conversionRate = computed(() => {
    const total = this.prospects().length;
    if (total === 0) return 0;
    return Math.round((this.convertedCount() / total) * 100);
  });

  protected readonly overdueValue = computed(() => (
    this.metricsReady() && !this.remindersUnavailable() ? String(this.overdueCount()) : '—'
  ));
  protected readonly todayValue = computed(() => (
    this.metricsReady() && !this.remindersUnavailable() ? String(this.todayCount()) : '—'
  ));
  protected readonly openValue = computed(() => (
    this.metricsReady() && !this.prospectsUnavailable() ? String(this.openLeadCount()) : '—'
  ));
  protected readonly convertedValue = computed(() => (
    this.metricsReady() && !this.prospectsUnavailable() ? String(this.convertedCount()) : '—'
  ));

  protected readonly followCounts = computed(() => ({
    due: this.overdueCount() + this.todayCount(),
    overdue: this.overdueCount(),
    today: this.todayCount(),
    upcoming: this.upcomingCount(),
  }));

  protected readonly followTabs = computed(() => [
    { key: 'due' as const, label: 'Due now', count: this.followCounts().due },
    { key: 'overdue' as const, label: 'Overdue', count: this.followCounts().overdue },
    { key: 'today' as const, label: 'Today', count: this.followCounts().today },
    { key: 'upcoming' as const, label: 'Upcoming', count: this.followCounts().upcoming },
  ]);

  private readonly allFollowRows = computed<FollowRow[]>(() => {
    const data = this.reminders();
    if (!data) return [];
    return [
      ...data.overdue.map((entry) => ({ entry, bucket: 'overdue' as const })),
      ...data.today.map((entry) => ({ entry, bucket: 'today' as const })),
      ...data.upcoming.map((entry) => ({ entry, bucket: 'upcoming' as const })),
    ];
  });

  protected readonly followRows = computed(() => {
    const filter = this.followFilter();
    const rows = this.allFollowRows();
    if (filter === 'due') return rows.filter((row) => row.bucket !== 'upcoming');
    return rows.filter((row) => row.bucket === filter);
  });

  protected readonly followEmptyTitle = computed(() => {
    switch (this.followFilter()) {
      case 'overdue': return 'No overdue follow-ups';
      case 'today': return 'Nothing due today';
      case 'upcoming': return 'No upcoming follow-ups';
      default: return 'You are clear for now';
    }
  });

  protected readonly followEmptyCopy = computed(() => {
    switch (this.followFilter()) {
      case 'overdue': return 'Every commitment is still on track. Use the quiet time to add a new prospect.';
      case 'today': return 'Nothing is scheduled for today. Check the upcoming bucket for what comes next.';
      case 'upcoming': return 'No future follow-ups are scheduled. Add one from a prospect detail page.';
      default: return 'No follow-ups are due right now. Start a new conversation to keep the pipeline moving.';
    }
  });

  protected readonly stageCounts = computed(() => {
    const counts = new Map<ProspectStage, number>();
    for (const lead of this.prospects()) {
      const stage = this.stageOf(lead);
      counts.set(stage, (counts.get(stage) ?? 0) + 1);
    }
    return counts;
  });

  protected readonly stageRows = computed<StageRow[]>(() => {
    const total = this.prospects().length;
    return STAGES.map((stage) => {
      const count = this.stageCounts().get(stage) ?? 0;
      return {
        stage,
        count,
        percent: total === 0 ? 0 : Math.round((count / total) * 100),
        tone: this.stageTone(stage),
      };
    });
  });

  protected readonly stageChips = computed(() => {
    const active = this.stageFilter();
    return [
      { key: 'all' as const, label: 'All stages', count: this.prospects().length },
      ...STAGES
        .map((stage) => ({
          key: stage,
          label: this.stageLabel(stage),
          count: this.stageCounts().get(stage) ?? 0,
        }))
        .filter((chip) => chip.count > 0 || chip.key === active),
    ];
  });

  private readonly reminderMap = computed(() => {
    const map = new Map<string, PipelineInspectorReminder>();
    for (const row of this.allFollowRows()) {
      if (!map.has(row.entry.prospectId)) {
        map.set(row.entry.prospectId, {
          bucket: row.bucket,
          date: row.entry.followUpDate,
          daysOverdue: row.entry.daysOverdue,
        });
      }
    }
    return map;
  });

  private readonly sortedProspects = computed(() => {
    const reminderMap = this.reminderMap();
    return [...this.prospects()].sort((a, b) => {
      const priority = (a.priority === 'high' ? 0 : 1) - (b.priority === 'high' ? 0 : 1);
      if (priority !== 0) return priority;

      const aReminder = reminderMap.get(a.id);
      const bReminder = reminderMap.get(b.id);
      const rank = (reminder?: PipelineInspectorReminder): number => {
        if (!reminder) return 3;
        if (reminder.bucket === 'overdue') return 0;
        if (reminder.bucket === 'today') return 1;
        return 2;
      };
      const rankDelta = rank(aReminder) - rank(bReminder);
      if (rankDelta !== 0) return rankDelta;

      const aDate = new Date(a.updatedAt ?? a.createdAt ?? 0).getTime();
      const bDate = new Date(b.updatedAt ?? b.createdAt ?? 0).getTime();
      return bDate - aDate;
    });
  });

  protected readonly filteredProspects = computed(() => {
    const stage = this.stageFilter();
    const query = this.query().trim().toLowerCase();
    return this.sortedProspects().filter((lead) => {
      if (stage !== 'all' && this.stageOf(lead) !== stage) return false;
      if (!query) return true;
      const haystack = [
        this.leadName(lead),
        lead.prospectPhone,
        lead.prospectEmail ?? '',
        lead.prospectSource,
        lead.notes ?? '',
        lead.relationship ?? '',
        this.stageOf(lead),
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
  });

  protected readonly prospectRows = computed<ProspectRow[]>(() => {
    const reminderMap = this.reminderMap();
    return this.filteredProspects().map((lead) => {
      const stage = this.stageOf(lead);
      return {
        lead,
        name: this.leadName(lead),
        initials: this.initials(lead),
        stage,
        stageLabel: this.stageLabel(stage),
        stageTone: this.stageTone(stage),
        phone: String(lead.prospectPhone ?? ''),
        source: lead.prospectSource || 'Direct',
        priorityHigh: lead.priority === 'high',
        reminder: reminderMap.get(lead.id) ?? null,
      };
    });
  });

  protected readonly hasActiveFilters = computed(() => (
    this.query().trim().length > 0 || this.stageFilter() !== 'all'
  ));

  protected readonly activeStage = computed<ProspectStage | null>(() => (
    this.view() === 'prospects' && this.stageFilter() !== 'all'
      ? this.stageFilter() as ProspectStage
      : null
  ));

  protected readonly queueCount = computed(() => (
    this.view() === 'prospects' ? this.prospectRows().length : this.followRows().length
  ));

  protected readonly selectedLead = computed<ProspectLead | null>(() => {
    const id = this.selectedId();
    if (!id) return null;
    const detail = this.selectedDetail();
    if (detail && detail.id === id) return detail as unknown as ProspectLead;
    return this.prospects().find((lead) => lead.id === id) ?? null;
  });

  protected readonly selectedReminder = computed(() => {
    const id = this.selectedId();
    return id ? this.reminderMap().get(id) ?? null : null;
  });

  protected photoOf(lead: ProspectLead | null): string | null {
    const id = lead?.convertedPartnerId;
    return id ? this.identities()[id]?.photo ?? null : null;
  }

  protected presenceOf(lead: ProspectLead | null) {
    const id = lead?.convertedPartnerId;
    return id ? this.identities()[id]?.presence ?? null : null;
  }

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.media = window.matchMedia('(max-width: 1179.98px)');
      this.narrow.set(this.media.matches);
      this.mediaListener = (event) => {
        this.narrow.set(event.matches);
        if (!event.matches && !this.selectedId() && this.prospects().length > 0) {
          this.selectLead(this.prospects()[0].id, false);
        }
      };
      this.media.addEventListener('change', this.mediaListener);
      this.destroyRef.onDestroy(() => {
        if (this.media && this.mediaListener) {
          this.media.removeEventListener('change', this.mediaListener);
        }
        document.body.style.overflow = '';
      });
    }

    effect(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      document.body.style.overflow = this.narrow() && this.selectedId() ? 'hidden' : '';
    });

    effect(() => {
      const ids = this.prospects()
        .map((lead) => lead.convertedPartnerId)
        .filter((id): id is string => Boolean(id));
      if (ids.length === 0) return;
      this.people.resolve(ids)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((map) => this.identities.update((current) => ({ ...current, ...map })));
    });
  }

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.remindersUnavailable.set(false);
    this.prospectsUnavailable.set(false);
    const partnerId = this.auth.currentUser()?.id ?? '';

    forkJoin({
      reminders: this.leads.reminders().pipe(catchError(() => of(null))),
      prospects: partnerId
        ? this.leads.listByPartner(partnerId, { limit: 200 }).pipe(catchError(() => of(null)))
        : of(null),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: ({ reminders, prospects }) => {
        this.reminders.set(reminders?.data ?? null);
        this.prospects.set(prospects?.data ?? []);
        this.prospectTotal.set(prospects?.meta?.total ?? prospects?.data?.length ?? 0);
        this.remindersUnavailable.set(!reminders);
        this.prospectsUnavailable.set(!prospects);

        if (!reminders && !prospects) {
          this.error.set('Could not load the pipeline. Check your connection and try again.');
        } else if (!reminders) {
          this.error.set('Follow-ups could not load. The prospect list is still available.');
        } else if (!prospects) {
          this.error.set('Prospects could not load. The follow-up queue is still available.');
        }

        const selected = this.selectedId();
        if (!this.narrow() && !selected && this.prospects().length > 0) {
          this.selectLead(this.prospects()[0].id, false);
        } else if (selected) {
          this.loadDetail(selected);
        }
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected selectLead(id: string, focus = true): void {
    this.selectedId.set(id);
    this.loadDetail(id);
    if (focus && this.narrow() && isPlatformBrowser(this.platformId)) {
      window.setTimeout(() => this.inspectorPane()?.nativeElement.focus(), 220);
    }
  }

  protected selectFollowUp(id: string): void {
    this.selectLead(id);
  }

  protected closeInspector(): void {
    const id = this.selectedId();
    this.detailToken += 1;
    this.selectedId.set(null);
    this.selectedDetail.set(null);
    this.selectedDetailError.set(null);
    if (this.narrow() && id && isPlatformBrowser(this.platformId)) {
      window.setTimeout(() => {
        const target = Array.from(document.querySelectorAll<HTMLElement>('[data-lead-id]'))
          .find((element) => element.dataset['leadId'] === id);
        target?.focus();
      }, 220);
    }
  }

  protected retryDetail(): void {
    const id = this.selectedId();
    if (id) this.loadDetail(id);
  }

  protected setView(view: QueueView): void {
    this.view.set(view);
  }

  protected setFollowFilter(filter: FollowFilter): void {
    this.followFilter.set(filter);
    this.view.set('followups');
  }

  protected setStageFilter(stage: 'all' | ProspectStage): void {
    this.stageFilter.set(stage);
    this.view.set('prospects');
  }

  protected setQuery(value: unknown): void {
    this.query.set(String(value ?? ''));
  }

  protected clearQuery(): void {
    this.query.set('');
  }

  protected clearProspectFilters(): void {
    this.query.set('');
    this.stageFilter.set('all');
  }

  protected focusOverdue(): void {
    this.view.set('followups');
    this.followFilter.set('overdue');
    this.scrollToQueue();
  }

  protected focusToday(): void {
    this.view.set('followups');
    this.followFilter.set('today');
    this.scrollToQueue();
  }

  protected focusOpenLeads(): void {
    this.view.set('prospects');
    this.stageFilter.set('all');
    this.query.set('');
    this.scrollToQueue();
  }

  protected focusConverted(): void {
    this.view.set('prospects');
    this.stageFilter.set('Converted');
    this.query.set('');
    this.scrollToQueue();
  }

  protected focusStage(stage: ProspectStage): void {
    this.view.set('prospects');
    this.stageFilter.set(stage);
    this.query.set('');
    this.scrollToQueue();
  }

  protected stageTone(stage: ProspectStage): string {
    switch (stage) {
      case 'Contacted': return 'contacted';
      case 'Interested': return 'interested';
      case 'In Negotiation': return 'negotiation';
      case 'Converted': return 'converted';
      case 'Closed': return 'closed';
      default: return 'new';
    }
  }

  protected stageLabel(stage: ProspectStage): string {
    return stage === 'In Negotiation' ? 'Negotiating' : stage;
  }

  @HostListener('document:keydown', ['$event'])
  protected handleShortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const typing = Boolean(target?.closest('input, textarea, select, [contenteditable="true"]'));

    if (event.key === 'Escape') {
      if (this.narrow() && this.selectedId()) {
        this.closeInspector();
        event.preventDefault();
        return;
      }
      if (this.query()) {
        this.clearQuery();
        event.preventDefault();
      }
      return;
    }

    if (
      event.key === '/'
      && !typing
      && !event.metaKey
      && !event.ctrlKey
      && !event.altKey
      && !(this.narrow() && this.selectedId())
    ) {
      event.preventDefault();
      this.view.set('prospects');
      window.setTimeout(() => this.searchInput()?.nativeElement.focus(), 0);
    }
  }

  private loadDetail(id: string): void {
    const token = ++this.detailToken;
    this.selectedDetail.set(null);
    this.selectedDetailLoading.set(true);
    this.selectedDetailError.set(null);
    this.leads.getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (token !== this.detailToken) return;
          this.selectedDetail.set(response.data ?? null);
          this.selectedDetailLoading.set(false);
        },
        error: (err: ApiError) => {
          if (token !== this.detailToken) return;
          this.selectedDetailError.set(userError(err));
          this.selectedDetailLoading.set(false);
        },
      });
  }

  private stageOf(lead: ProspectLead): ProspectStage {
    return (lead.status?.stage ?? 'New') as ProspectStage;
  }

  private leadName(lead: ProspectLead): string {
    return `${lead.prospectName ?? ''} ${lead.prospectSurname ?? ''}`.trim() || 'Unnamed prospect';
  }

  private initials(lead: ProspectLead): string {
    const parts = [lead.prospectName, lead.prospectSurname]
      .filter((part): part is string => Boolean(part?.trim()));
    if (parts.length === 0) return '?';
    return parts.slice(0, 2).map((part) => part.trim().charAt(0).toUpperCase()).join('');
  }

  private scrollToQueue(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    window.setTimeout(() => {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      this.queuePane()?.nativeElement.scrollIntoView({ behavior, block: 'start' });
    }, 0);
  }
}
