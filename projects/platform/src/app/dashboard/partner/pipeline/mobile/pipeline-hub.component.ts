import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ProspectCardComponent } from './prospect-card.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError, userError } from '../../../../core/http/api-error';
import { PeopleIdentityService, PersonIdentity } from '../../../../_common/services/people-identity.service';
import { PresenceStatus } from '../../../../core/presence/presence.service';
import { LeadPipelineService } from '../../prospects/lead-pipeline/lead-pipeline.service';
import {
  ProspectLead,
  ProspectStage,
  ReminderEntry,
  RemindersData,
  STAGE_ORDER,
} from '../../prospects/lead-pipeline/lead.models';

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

type ReminderInfo = {
  bucket: FollowBucket;
  date: string;
  daysOverdue: number;
};

type ProspectRow = {
  lead: ProspectLead;
  name: string;
  initials: string;
  photo: string | null;
  presence: PresenceStatus;
  phone: string;
  source: string;
  stage: ProspectStage;
  stageLabel: string;
  stageTone: string;
  highPriority: boolean;
  interest: string;
  reminder: ReminderInfo | null;
  consentMissing: boolean;
  canContact: boolean;
  telHref: string;
  waHref: string;
};

const STAGES: ProspectStage[] = [...STAGE_ORDER, 'Closed'];

/**
 * Native mobile pipeline hub.
 *
 * Daily focus metrics, a follow-up queue, interactive stage health and a
 * searchable prospect book backed by the existing pipeline reads.
 */
@Component({
  selector: 'async-pipeline-hub-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    MatButtonModule,
    MatIconModule,
    RouterModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    ProspectCardComponent,
  ],
  templateUrl: './pipeline-hub.component.html',
  styleUrls: ['./pipeline-hub.component.scss'],
})
export class PipelineHubMobileComponent implements OnInit {
  private readonly leads = inject(LeadPipelineService);
  private readonly auth = inject(AuthService);
  private readonly people = inject(PeopleIdentityService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly prospectSection = viewChild<ElementRef<HTMLElement>>('prospectSection');

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly reminders = signal<RemindersData | null>(null);
  protected readonly prospects = signal<ProspectLead[]>([]);
  protected readonly prospectTotal = signal(0);
  protected readonly remindersUnavailable = signal(false);
  protected readonly prospectsUnavailable = signal(false);
  protected readonly identities = signal<Record<string, PersonIdentity>>({});

  protected readonly followFilter = signal<FollowFilter>('due');
  protected readonly stageFilter = signal<StageFilter>('all');
  protected readonly query = signal('');
  protected readonly visibleLimit = signal(8);

  protected readonly hasData = computed(() => (
    this.prospects().length > 0 || this.reminders() !== null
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

  private readonly statsReady = computed(() => (
    this.hasData() || (!this.loading() && !this.error())
  ));

  protected readonly overdueValue = computed(() => (
    this.statsReady() && !this.remindersUnavailable() ? String(this.overdueCount()) : '—'
  ));

  protected readonly todayValue = computed(() => (
    this.statsReady() && !this.remindersUnavailable() ? String(this.todayCount()) : '—'
  ));

  protected readonly openValue = computed(() => (
    this.statsReady() && !this.prospectsUnavailable() ? String(this.openLeadCount()) : '—'
  ));

  protected readonly focusMessage = computed(() => {
    if (this.loading()) return 'Loading your pipeline and today’s follow-ups…';
    if (this.error() && !this.hasData()) return 'Pipeline data is unavailable right now. Try again in a moment.';
    if (this.remindersUnavailable() || this.prospectsUnavailable()) {
      return 'Part of your pipeline could not load. Retry to refresh the full picture.';
    }

    const overdue = this.overdueCount();
    const today = this.todayCount();
    const open = this.openLeadCount();

    if (overdue > 0) {
      return `${overdue} follow-up${overdue === 1 ? '' : 's'} overdue. Start with the warmest conversation.`;
    }
    if (today > 0) {
      return `${today} follow-up${today === 1 ? '' : 's'} due today. Keep your momentum.`;
    }
    if (open > 0) {
      return `You are clear on follow-ups. ${open} open lead${open === 1 ? '' : 's'} still in play.`;
    }
    if (this.prospects().length > 0) {
      return 'No open leads right now. Add a new prospect to restart the pipeline.';
    }
    return 'No prospects yet. Add your first contact to start building momentum.';
  });

  private readonly allFollowRows = computed<FollowRow[]>(() => {
    const data = this.reminders();
    if (!data) return [];
    return [
      ...data.overdue.map((entry) => ({ entry, bucket: 'overdue' as const })),
      ...data.today.map((entry) => ({ entry, bucket: 'today' as const })),
      ...data.upcoming.map((entry) => ({ entry, bucket: 'upcoming' as const })),
    ];
  });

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

  protected readonly followRows = computed(() => {
    const filter = this.followFilter();
    const rows = this.allFollowRows();
    const filtered = filter === 'due'
      ? rows.filter((row) => row.bucket !== 'upcoming')
      : rows.filter((row) => row.bucket === filter);
    return filtered.slice(0, 8);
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
      case 'today': return 'Nothing is scheduled for today. The next follow-up is under Upcoming.';
      case 'upcoming': return 'No future follow-ups are scheduled. Add one from a prospect detail page.';
      default: return 'No follow-ups are due right now. Keep your pipeline moving by starting a new conversation.';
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
    if (total === 0) return [];
    return STAGES
      .map((stage) => {
        const count = this.stageCounts().get(stage) ?? 0;
        return {
          stage,
          count,
          percent: Math.round((count / total) * 100),
          tone: this.stageTone(stage),
        };
      })
      .filter((row) => row.count > 0);
  });

  protected readonly stageChips = computed(() => [
    { key: 'all' as const, label: 'All', count: this.prospects().length },
    ...STAGES.map((stage) => ({
      key: stage,
      label: this.stageLabel(stage),
      count: this.stageCounts().get(stage) ?? 0,
    })),
  ]);

  protected readonly conversionRate = computed(() => {
    const total = this.prospects().length;
    if (total === 0) return 0;
    return Math.round(((this.stageCounts().get('Converted') ?? 0) / total) * 100);
  });

  private readonly reminderMap = computed(() => {
    const map = new Map<string, ReminderInfo>();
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
      const aPriority = a.priority === 'high' ? 0 : 1;
      const bPriority = b.priority === 'high' ? 0 : 1;
      if (aPriority !== bPriority) return aPriority - bPriority;

      const aReminder = reminderMap.get(a.id);
      const bReminder = reminderMap.get(b.id);
      const aRank = this.reminderRank(aReminder);
      const bRank = this.reminderRank(bReminder);
      if (aRank !== bRank) return aRank - bRank;
      if (aReminder && bReminder && aReminder.daysOverdue !== bReminder.daysOverdue) {
        return bReminder.daysOverdue - aReminder.daysOverdue;
      }

      const aDate = new Date(a.updatedAt ?? a.createdAt ?? 0).getTime();
      const bDate = new Date(b.updatedAt ?? b.createdAt ?? 0).getTime();
      return bDate - aDate;
    });
  });

  protected readonly filteredProspects = computed(() => {
    const query = this.query().trim().toLowerCase();
    const stage = this.stageFilter();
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
      const phone = String(lead.prospectPhone ?? '').trim();
      const digits = phone.replace(/\D/g, '');
      const consentMissing = lead.consentToContact === false;
      const canContact = !consentMissing && digits.length >= 10;
      const communications = lead.communications ?? [];
      const lastInterest = communications.length > 0
        ? communications[communications.length - 1].interestLevel
        : undefined;
      const identity = lead.convertedPartnerId ? this.identities()[lead.convertedPartnerId] : null;

      return {
        lead,
        name: this.leadName(lead),
        initials: this.initials(lead),
        photo: identity?.photo ?? null,
        presence: identity?.presence ?? null,
        phone,
        source: lead.prospectSource || 'Direct',
        stage,
        stageLabel: this.stageLabel(stage),
        stageTone: this.stageTone(stage),
        highPriority: lead.priority === 'high',
        interest: lastInterest
          ? `${lastInterest.charAt(0).toUpperCase()}${lastInterest.slice(1)} interest`
          : 'No contact logged',
        reminder: reminderMap.get(lead.id) ?? null,
        consentMissing,
        canContact,
        telHref: `tel:${phone.replace(/[^\d+]/g, '')}`,
        waHref: `https://wa.me/${this.whatsappNumber(digits)}`,
      };
    });
  });

  protected readonly visibleProspectRows = computed(() => (
    this.prospectRows().slice(0, this.visibleLimit())
  ));

  protected readonly hasMoreProspects = computed(() => (
    this.prospectRows().length > this.visibleLimit()
  ));

  protected readonly hiddenProspectCount = computed(() => (
    Math.max(this.prospectRows().length - this.visibleLimit(), 0)
  ));

  protected readonly hasActiveProspectFilters = computed(() => (
    this.query().trim().length > 0 || this.stageFilter() !== 'all'
  ));

  constructor() {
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
          this.error.set('Could not load your pipeline. Check your connection and try again.');
        } else if (!reminders) {
          this.error.set('Follow-ups could not load. Your prospects are still available.');
        } else if (!prospects) {
          this.error.set('Prospects could not load. Your follow-up queue is still available.');
        }
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected setFollowFilter(filter: FollowFilter): void {
    this.followFilter.set(filter);
  }

  protected setStageFilter(stage: 'all' | ProspectStage): void {
    this.stageFilter.set(stage);
    this.visibleLimit.set(8);
  }

  protected focusStage(stage: ProspectStage): void {
    this.stageFilter.set(stage);
    this.query.set('');
    this.visibleLimit.set(8);
    window.setTimeout(() => {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      this.prospectSection()?.nativeElement.scrollIntoView({ behavior, block: 'start' });
    }, 0);
  }

  protected setQuery(value: unknown): void {
    this.query.set(String(value ?? ''));
    this.visibleLimit.set(8);
  }

  protected clearQuery(): void {
    this.query.set('');
    this.visibleLimit.set(8);
  }

  protected clearProspectFilters(): void {
    this.query.set('');
    this.stageFilter.set('all');
    this.visibleLimit.set(8);
  }

  protected showMoreProspects(): void {
    this.visibleLimit.update((limit) => limit + 8);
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

  private reminderRank(reminder: ReminderInfo | undefined): number {
    if (!reminder) return 3;
    if (reminder.bucket === 'overdue') return 0;
    if (reminder.bucket === 'today') return 1;
    return 2;
  }

  private whatsappNumber(digits: string): string {
    if (digits.length === 11 && digits.startsWith('0')) return `234${digits.slice(1)}`;
    return digits;
  }
}
