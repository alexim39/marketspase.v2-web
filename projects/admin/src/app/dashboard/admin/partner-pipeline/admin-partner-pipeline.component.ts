import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, forkJoin } from 'rxjs';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import { AdminService } from '../../../core/admin/admin.service';
import { ManagedPartner } from '../../../core/admin/admin.models';
import { ApiError, userError } from '../../../core/http/api-error';
import { LeadPipelineService } from '../../partner/prospects/lead-pipeline/lead-pipeline.service';
import {
  ProspectCommunication,
  ProspectLead,
  ProspectStage,
  StageHistoryEntry,
  STAGE_ORDER,
  STAGE_TONE,
  StuckEntry,
} from '../../partner/prospects/lead-pipeline/lead.models';

type PipelineSort = 'newest' | 'touched' | 'name' | 'stuck';

const PIPELINE_STAGES: ProspectStage[] = [...STAGE_ORDER, 'Closed'];

const SORT_OPTIONS: ReadonlyArray<{ value: PipelineSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'touched', label: 'Recently touched' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'stuck', label: 'Most stuck' },
];

/**
 * Admin read-only pipeline explorer. Pick any member from the directory,
 * then inspect stage distribution, conversion health, stuck prospects and
 * the full record behind each lead. Stage moves and conversions stay with
 * the owner/upline — this page never mutates a prospect.
 */
@Component({
  selector: 'async-admin-partner-pipeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DatePipe,
    DecimalPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    PageHeaderComponent,
  ],
  templateUrl: './admin-partner-pipeline.component.html',
  styleUrls: ['./admin-partner-pipeline.component.scss'],
})
export class AdminPartnerPipelineComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly pipeline = inject(LeadPipelineService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sortOptions = SORT_OPTIONS;

  protected readonly memberQuery = signal('');
  protected readonly searching = signal(false);
  protected readonly searched = signal(false);
  protected readonly candidates = signal<ManagedPartner[]>([]);
  protected readonly memberError = signal<string | null>(null);
  protected readonly subject = signal<ManagedPartner | null>(null);

  protected readonly loading = signal(false);
  protected readonly pipelineError = signal<string | null>(null);
  protected readonly items = signal<ProspectLead[]>([]);
  protected readonly totalItems = signal(0);
  protected readonly apiStageCounts = signal<Record<string, number> | null>(null);
  protected readonly stuckEntries = signal<StuckEntry[]>([]);

  protected readonly stageFilter = signal<ProspectStage | null>(null);
  protected readonly stuckOnly = signal(false);
  protected readonly leadQuery = signal('');
  protected readonly sort = signal<PipelineSort>('newest');
  protected readonly selectedLeadId = signal<string | null>(null);

  protected readonly stageCounts = computed(() => PIPELINE_STAGES.map((stage) => ({
    stage,
    count: this.stageCount(stage),
  })));

  protected readonly stuckMap = computed(() => {
    const map: Record<string, StuckEntry> = {};
    for (const entry of this.stuckEntries()) map[entry.prospectId] = entry;
    return map;
  });

  protected readonly stuckCount = computed(() => this.stuckEntries().length);

  protected readonly worstStuck = computed(
    () => [...this.stuckEntries()].sort((a, b) => b.overBy - a.overBy || b.daysInStage - a.daysInStage)[0] ?? null,
  );

  protected readonly convertedCount = computed(() => this.stageCount('Converted'));
  protected readonly closedCount = computed(() => this.stageCount('Closed'));
  protected readonly activeCount = computed(
    () => Math.max(0, this.totalItems() - this.convertedCount() - this.closedCount()),
  );
  protected readonly conversionRate = computed(() => {
    const total = this.totalItems();
    return total > 0 ? Math.round((this.convertedCount() / total) * 100) : 0;
  });

  protected readonly filtered = computed(() => {
    let rows = [...this.items()];
    const stage = this.stageFilter();
    if (stage) rows = rows.filter((lead) => this.stageOf(lead) === stage);

    const stuck = this.stuckMap();
    if (this.stuckOnly()) rows = rows.filter((lead) => !!stuck[lead.id]);

    const query = this.leadQuery().trim().toLowerCase();
    if (query) {
      rows = rows.filter((lead) => {
        const haystack = [
          this.names(lead),
          lead.prospectPhone,
          lead.prospectEmail,
          lead.prospectSource,
          lead.relationship,
          lead.notes,
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(query);
      });
    }

    const mode = this.sort();
    rows.sort((a, b) => {
      if (mode === 'touched') return this.time(b.updatedAt) - this.time(a.updatedAt);
      if (mode === 'name') return this.names(a).localeCompare(this.names(b));
      if (mode === 'stuck') {
        const delta = (stuck[b.id]?.overBy ?? -1) - (stuck[a.id]?.overBy ?? -1);
        return delta !== 0 ? delta : this.time(b.updatedAt) - this.time(a.updatedAt);
      }
      return this.time(b.createdAt) - this.time(a.createdAt);
    });
    return rows;
  });

  protected readonly selectedLead = computed(
    () => this.filtered().find((lead) => lead.id === this.selectedLeadId()) ?? null,
  );

  protected readonly hasFilters = computed(
    () => !!this.stageFilter() || this.stuckOnly() || !!this.leadQuery().trim(),
  );

  private readonly memberSearch$ = new Subject<string>();
  private memberSearchRequest = 0;
  private pipelineRequest = 0;

  ngOnInit(): void {
    this.memberSearch$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((query) => this.runMemberSearch(query));
  }

  protected onMemberQuery(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.memberQuery.set(value);
    this.memberSearch$.next(value.trim());
  }

  protected clearMemberSearch(): void {
    this.memberSearchRequest++;
    this.memberQuery.set('');
    this.candidates.set([]);
    this.searched.set(false);
    this.searching.set(false);
    this.memberError.set(null);
  }

  protected focusMemberSearch(): void {
    this.clearMemberSearch();
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      const input = document.getElementById('member-search') as HTMLInputElement | null;
      input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      input?.focus({ preventScroll: true });
    }, 0);
  }

  protected retryMemberSearch(): void {
    const query = this.memberQuery().trim();
    if (query.length >= 2) this.runMemberSearch(query);
  }

  protected selectMember(member: ManagedPartner): void {
    if (this.subject()?.id === member.id) {
      this.clearMemberSearch();
      return;
    }
    this.clearMemberSearch();
    this.subject.set(member);
    this.resetPipeline();
    this.reload();
    if (this.isNarrow()) this.reveal('pipeline-context');
  }

  protected reload(): void {
    const subject = this.subject();
    if (!subject) return;
    const request = ++this.pipelineRequest;
    this.loading.set(true);
    this.pipelineError.set(null);
    forkJoin({
      list: this.pipeline.listByPartner(subject.id, { limit: 500 }),
      stuck: this.pipeline.stuck(subject.id),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ list, stuck }) => {
          if (request !== this.pipelineRequest) return;
          const items = list.data ?? [];
          this.items.set(items);
          this.totalItems.set(list.meta?.total ?? items.length);
          this.apiStageCounts.set(list.meta?.stageCounts ?? null);
          this.stuckEntries.set(stuck.data ?? []);
          this.loading.set(false);
          this.ensureSelection();
        },
        error: (err: ApiError) => {
          if (request !== this.pipelineRequest) return;
          this.pipelineError.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected memberName(member: ManagedPartner): string {
    return `${member.name ?? ''} ${member.surname ?? ''}`.trim() || member.username;
  }

  protected memberContact(member: ManagedPartner): string {
    return [member.phone, member.email].filter(Boolean).join(' · ') || 'No contact on file';
  }

  protected openMember(id: string): void {
    void this.router.navigate(['/members', id]);
  }

  protected stageCount(stage: ProspectStage): number {
    const meta = this.apiStageCounts();
    if (meta) return Number(meta[stage] ?? 0);
    return this.items().filter((lead) => this.stageOf(lead) === stage).length;
  }

  protected stagePercent(stage: ProspectStage): number {
    const total = this.totalItems();
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (this.stageCount(stage) / total) * 100));
  }

  protected stageTone(stage: ProspectStage): string {
    const tone = STAGE_TONE[stage] ?? 'dp-status--neutral';
    return tone.replace('dp-status--', '');
  }

  protected stageOf(lead: ProspectLead): ProspectStage {
    return (lead.status?.stage ?? 'New') as ProspectStage;
  }

  protected toneOf(lead: ProspectLead): string {
    return STAGE_TONE[this.stageOf(lead)] ?? 'dp-status--neutral';
  }

  protected names(lead: ProspectLead): string {
    return `${lead.prospectName ?? ''} ${lead.prospectSurname ?? ''}`.trim() || 'Unnamed';
  }

  protected stuckEntry(lead: ProspectLead): StuckEntry | null {
    return this.stuckMap()[lead.id] ?? null;
  }

  protected stuckDays(lead: ProspectLead): number | null {
    return this.stuckEntry(lead)?.daysInStage ?? null;
  }

  protected stageEnteredOn(lead: ProspectLead): string | null {
    return lead.status?.stageEnteredAt ?? lead.updatedAt ?? null;
  }

  protected stageHistory(lead: ProspectLead): StageHistoryEntry[] {
    return [...(lead.stageHistory ?? [])]
      .sort((a, b) => this.time(a.at) - this.time(b.at))
      .slice(-8);
  }

  protected recentActivity(lead: ProspectLead): ProspectCommunication[] {
    return [...(lead.communications ?? [])]
      .sort((a, b) => this.time(b.date) - this.time(a.date))
      .slice(0, 3);
  }

  protected communicationIcon(type?: string): string {
    const icons: Record<string, string> = {
      call: 'call',
      email: 'mail',
      text: 'sms',
      zoom: 'videocam',
      whatsapp: 'chat',
      presentation: 'slideshow',
    };
    return icons[type ?? ''] ?? 'forum';
  }

  protected communicationLabel(type?: string): string {
    if (!type) return 'Activity';
    return `${type.charAt(0).toUpperCase()}${type.slice(1)}`;
  }

  protected interestLabel(level?: string): string {
    if (!level) return 'Interest not set';
    return `${level.charAt(0).toUpperCase()}${level.slice(1)} interest`;
  }

  protected fromStage(entry: StageHistoryEntry): string {
    return entry.from || 'New';
  }

  protected stuckDetail(): string {
    const worst = this.worstStuck();
    if (!worst) return 'All moving on time';
    return `Worst: ${worst.daysInStage}d in ${worst.stage}`;
  }

  protected shortId(id: string): string {
    return id?.length > 10 ? `…${id.slice(-6)}` : (id ?? '—');
  }

  protected toggleStage(stage: ProspectStage): void {
    this.stageFilter.set(this.stageFilter() === stage ? null : stage);
    this.ensureSelection();
  }

  protected clearStage(): void {
    this.stageFilter.set(null);
    this.ensureSelection();
  }

  protected toggleStuckOnly(): void {
    this.stuckOnly.set(!this.stuckOnly());
    this.ensureSelection();
  }

  protected showStuckOnly(): void {
    this.stageFilter.set(null);
    this.leadQuery.set('');
    this.stuckOnly.set(true);
    this.ensureSelection();
    this.scrollTo('prospect-list');
  }

  protected onLeadQuery(event: Event): void {
    this.leadQuery.set((event.target as HTMLInputElement).value);
    this.ensureSelection();
  }

  protected clearLeadQuery(): void {
    this.leadQuery.set('');
    this.ensureSelection();
  }

  protected setSort(value: PipelineSort): void {
    this.sort.set(value);
    this.ensureSelection();
  }

  protected clearProspectFilters(): void {
    this.stageFilter.set(null);
    this.stuckOnly.set(false);
    this.leadQuery.set('');
    this.ensureSelection();
  }

  protected selectLead(lead: ProspectLead, reveal = true): void {
    this.selectedLeadId.set(lead.id);
    if (reveal) this.reveal('lead-detail');
  }

  protected clearLeadSelection(): void {
    this.selectedLeadId.set(null);
    this.reveal('prospect-list');
  }

  private runMemberSearch(query: string): void {
    const request = ++this.memberSearchRequest;
    if (query.length < 2) {
      this.candidates.set([]);
      this.searched.set(false);
      this.searching.set(false);
      this.memberError.set(null);
      return;
    }
    this.searching.set(true);
    this.memberError.set(null);
    this.admin
      .directory({ q: query, limit: 8 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.memberSearchRequest) return;
          this.candidates.set(res.data?.items ?? []);
          this.searched.set(true);
          this.searching.set(false);
        },
        error: (err: ApiError) => {
          if (request !== this.memberSearchRequest) return;
          this.memberError.set(userError(err));
          this.searching.set(false);
        },
      });
  }

  private resetPipeline(): void {
    this.pipelineRequest++;
    this.items.set([]);
    this.totalItems.set(0);
    this.apiStageCounts.set(null);
    this.stuckEntries.set([]);
    this.stageFilter.set(null);
    this.stuckOnly.set(false);
    this.leadQuery.set('');
    this.selectedLeadId.set(null);
    this.pipelineError.set(null);
  }

  private ensureSelection(): void {
    const rows = this.filtered();
    const current = this.selectedLeadId();
    if (current && rows.some((lead) => lead.id === current)) return;
    if (rows.length > 0 && !this.isNarrow()) {
      this.selectLead(rows[0], false);
      return;
    }
    this.selectedLeadId.set(null);
  }

  private time(value: string | null | undefined): number {
    if (!value) return 0;
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : 0;
  }

  private isNarrow(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 1220px)').matches;
  }

  private reveal(id: string): void {
    if (this.isNarrow()) this.scrollTo(id);
  }

  private scrollTo(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }
}
