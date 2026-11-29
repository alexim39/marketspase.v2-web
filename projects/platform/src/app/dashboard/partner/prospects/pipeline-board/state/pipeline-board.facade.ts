import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { PresenceStatus } from '../../../../../core/presence/presence.service';
import {
  PeopleIdentityService,
  PersonIdentity,
} from '../../../../../_common/services/people-identity.service';
import { LeadPipelineService } from '../../lead-pipeline/lead-pipeline.service';
import { CollectCodeComponent } from '../../../contacts/manage/details/collect-code.component';
import {
  nextStage,
  ProspectLead,
  ProspectStage,
  STAGE_META,
  STAGE_ORDER,
  StuckEntry,
} from '../../lead-pipeline/lead.models';
import { formatStuckDuration } from '../../stuck-duration';

/** Shared Kanban board state, filters and drag/move/convert actions. */
@Injectable()
export class PipelineBoardFacade {
  private readonly leads = inject(LeadPipelineService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly people = inject(PeopleIdentityService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly rows = signal<ProspectLead[]>([]);
  readonly search = signal('');
  readonly stuckOnly = signal(false);
  readonly stuckDays = signal<Record<string, StuckEntry>>({});
  readonly identities = signal<Record<string, PersonIdentity>>({});
  readonly actingId = signal<string | null>(null);
  readonly pendingConvert = signal<ProspectLead | null>(null);
  readonly convertedNotice = signal<{ name: string; leadId: string } | null>(null);
  readonly boardStages: ProspectStage[] = [...STAGE_ORDER, 'Closed'];
  readonly stuckDuration = formatStuckDuration;
  private started = false;

  readonly columnIds = computed(() => this.boardStages.map((stage) => this.columnId(stage)));
  readonly columns = computed(() => {
    const query = this.search().trim().toLowerCase();
    const stuckOnly = this.stuckOnly();
    return this.boardStages.map((stage) => ({
      stage,
      meta: STAGE_META[stage],
      cards: this.rows()
        .filter((lead) => {
          if ((lead.status?.stage ?? 'New') !== stage) return false;
          if (stuckOnly && !this.stuckDays()[lead.id]) return false;
          if (!query) return true;
          const hay = `${lead.prospectName} ${lead.prospectSurname ?? ''} ${lead.prospectPhone} ${lead.prospectEmail ?? ''}`.toLowerCase();
          return hay.includes(query);
        })
        .sort((a, b) => this.sortCards(a, b)),
    }));
  });

  readonly totalCards = computed(() => this.rows().length);
  readonly visibleCards = computed(() =>
    this.columns().reduce((sum, column) => sum + column.cards.length, 0),
  );
  readonly activeCount = computed(() => this.rows().filter((lead) => {
    const stage = lead.status?.stage ?? 'New';
    return stage !== 'Converted' && stage !== 'Closed';
  }).length);
  readonly openCount = this.activeCount;
  readonly convertedCount = computed(() =>
    this.rows().filter((lead) => lead.status?.stage === 'Converted').length,
  );
  readonly stuckCount = computed(() =>
    this.rows().filter((lead) => !!this.stuckDays()[lead.id]).length,
  );
  readonly conversionRate = computed(() => {
    const total = this.totalCards();
    return total > 0 ? Math.round((this.convertedCount() / total) * 100) : null;
  });
  readonly hasFilters = computed(() => this.search().trim().length > 0 || this.stuckOnly());

  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.reload();
  }

  columnId(stage: ProspectStage): string { return `col-${stage}`; }

  reload(): void {
    const partnerId = this.auth.currentUser()?.id;
    if (!partnerId) {
      this.error.set('Session expired. Please sign in again.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      leads: this.leads.listByPartner(partnerId, { limit: 200 }),
      stuck: this.leads.stuck(partnerId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ leads, stuck }) => {
          const rows = leads.data ?? [];
          const stuckRows = stuck.data ?? [];
          if (stuckRows.length === 0) this.stuckOnly.set(false);
          this.rows.set(rows);
          this.stuckDays.set(Object.fromEntries(stuckRows.map((s) => [s.prospectId, s])));
          this.resolveConvertedIdentities(rows);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  names(lead: ProspectLead): string { return this.leads.prospectName(lead); }

  initials(lead: ProspectLead): string {
    const parts = `${lead.prospectName ?? ''} ${lead.prospectSurname ?? ''}`.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'P';
    const first = parts[0][0] ?? '';
    const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
    return `${first}${last}`.toUpperCase();
  }

  stageTone(stage: ProspectStage): string {
    switch (stage) {
      case 'Contacted': return 'contacted';
      case 'Interested': return 'interested';
      case 'In Negotiation': return 'negotiation';
      case 'Converted': return 'converted';
      case 'Closed': return 'closed';
      default: return 'new';
    }
  }

  stageLabel(stage: ProspectStage): string { return STAGE_META[stage].label; }

  currentStage(lead: ProspectLead): ProspectStage {
    return (lead.status?.stage ?? 'New') as ProspectStage;
  }

  nextOf(lead: ProspectLead): ProspectStage | null {
    const next = nextStage(lead.status?.stage);
    return next ?? null;
  }

  isConverted(lead: ProspectLead): boolean { return lead.status?.stage === 'Converted'; }

  isClosed(lead: ProspectLead): boolean { return lead.status?.stage === 'Closed'; }

  canConvert(lead: ProspectLead): boolean {
    const stage = this.currentStage(lead);
    return stage !== 'Converted' && stage !== 'Closed';
  }

  interest(lead: ProspectLead): string { return this.leads.lastInterest(lead); }

  stuckOf(lead: ProspectLead): StuckEntry | null { return this.stuckDays()[lead.id] ?? null; }

  stageDays(lead: ProspectLead): number {
    const at = lead.status?.stageEnteredAt ?? lead.updatedAt ?? lead.createdAt;
    const ms = at ? new Date(at).getTime() : NaN;
    if (!Number.isFinite(ms)) return 0;
    return Math.max(0, Math.floor((Date.now() - ms) / 86_400_000));
  }

  stageAgeLabel(lead: ProspectLead): string {
    const days = this.stageDays(lead);
    return days === 0 ? 'Today' : `${this.stuckDuration(days)} in stage`;
  }

  identityOf(lead: ProspectLead): PersonIdentity | null {
    const id = lead.convertedPartnerId;
    return id ? this.identities()[id] ?? null : null;
  }

  leadPhoto(lead: ProspectLead): string | null {
    return this.identityOf(lead)?.photo ?? null;
  }

  leadPresence(lead: ProspectLead): PresenceStatus {
    return this.identityOf(lead)?.presence ?? null;
  }

  stageDetail(stage: ProspectStage): string {
    switch (stage) {
      case 'New': return 'Fresh contact, not reached yet';
      case 'Contacted': return 'You have reached out';
      case 'Interested': return 'Warm and wants more detail';
      case 'In Negotiation': return 'Discussing the offer';
      case 'Converted': return 'Enrols them and creates a signup link';
      case 'Closed': return 'Marked lost — reopen any time';
      default: return 'Move this deal to another stage';
    }
  }

  toggleStuckOnly(): void {
    if (this.stuckCount() === 0) return;
    this.stuckOnly.set(!this.stuckOnly());
  }

  clearFilters(): void {
    this.search.set('');
    this.stuckOnly.set(false);
  }

  drop(event: CdkDragDrop<ProspectLead[]>, target: ProspectStage): void {
    if (event.previousContainer === event.container) return;
    const lead = event.item.data as ProspectLead;
    if (!lead) return;
    this.requestMove(lead, target);
  }

  requestMove(lead: ProspectLead, target: ProspectStage): void {
    if (this.currentStage(lead) === target) return;
    if (target === 'Converted') {
      this.pendingConvert.set(lead);
      return;
    }
    this.advance(lead, target);
  }

  advance(lead: ProspectLead, stage: ProspectStage): void {
    this.actingId.set(lead.id);
    this.leads.advanceStage(lead.id, stage)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.snack.open(`${this.names(lead)} moved to ${STAGE_META[stage].label}`, 'Close', { duration: 2600 });
          this.reload();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }

  referralLink(): string | null {
    const username = String(this.auth.currentUser()?.username ?? '').trim();
    if (!username || typeof location === 'undefined') return null;
    return `${location.origin}/join?ref=${encodeURIComponent(username)}`;
  }

  conversionLink(leadId: string): string | null {
    const base = this.referralLink();
    return base ? `${base}&lead=${encodeURIComponent(leadId)}` : null;
  }

  copyConversionLink(leadId: string): void {
    const url = this.conversionLink(leadId);
    if (!url) return;
    const done = () => this.snack.open('Signup link copied — this lead will join your team', 'Close', { duration: 3000 });
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, done);
    else done();
  }

  shareConversion(leadId: string, name: string): void {
    const url = this.conversionLink(leadId);
    if (!url || typeof window === 'undefined') return;
    const text = `Hi ${name}, your MarketSpase signup link is ready: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  confirmConvert(): void {
    const lead = this.pendingConvert();
    if (!lead) return;
    this.pendingConvert.set(null);
    this.dialog.open(CollectCodeComponent, { data: { ...lead, _id: lead.id } })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res: { converted?: boolean } | undefined) => {
        if (res?.converted) {
          this.convertedNotice.set({ name: this.names(lead), leadId: lead.id });
          this.reload();
        }
      });
  }

  private resolveConvertedIdentities(rows: ProspectLead[]): void {
    const ids = [...new Set(
      rows
        .map((lead) => String(lead.convertedPartnerId ?? '').trim())
        .filter((id) => /^[a-fA-F0-9]{24}$/.test(id)),
    )];
    if (ids.length === 0) {
      this.identities.set({});
      return;
    }
    this.people.resolve(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((identities) => this.identities.set(identities));
  }

  private sortCards(a: ProspectLead, b: ProspectLead): number {
    const stuckA = this.stuckDays()[a.id] ? 1 : 0;
    const stuckB = this.stuckDays()[b.id] ? 1 : 0;
    if (stuckA !== stuckB) return stuckB - stuckA;
    const priorityA = a.priority === 'high' ? 1 : 0;
    const priorityB = b.priority === 'high' ? 1 : 0;
    if (priorityA !== priorityB) return priorityB - priorityA;
    return this.stageTime(a) - this.stageTime(b);
  }

  private stageTime(lead: ProspectLead): number {
    const at = lead.status?.stageEnteredAt ?? lead.updatedAt ?? lead.createdAt;
    const ms = at ? new Date(at).getTime() : 0;
    return Number.isFinite(ms) ? ms : 0;
  }
}
