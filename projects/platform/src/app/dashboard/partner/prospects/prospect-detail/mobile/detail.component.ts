import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { DatePipe, TitleCasePipe, isPlatformBrowser } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { ProspectStage, STAGE_ORDER } from '../../lead-pipeline/lead.models';
import { ProspectDetailFacade } from '../state/prospect-detail.facade';
import { ProspectActivitySheetComponent } from './activity-sheet.component';

type TimelineFilter = 'all' | 'comm' | 'stage';
type StageState = 'done' | 'current' | 'upcoming';

/**
 * Native mobile prospect detail.
 *
 * Lead overview, direct outreach, stage progression, activity timeline,
 * contact context and a mobile activity-log sheet.
 */
@Component({
  selector: 'async-prospect-detail-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    TitleCasePipe,
    MatButtonModule,
    MatIconModule,
    RouterModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    AvatarComponent,
    ProspectActivitySheetComponent,
  ],
  templateUrl: './detail.component.html',
  styleUrls: ['./detail.component.scss'],
})
export class ProspectDetailMobileComponent implements OnInit {
  private readonly facade = inject(ProspectDetailFacade);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = this.facade.loading;
  protected readonly acting = this.facade.acting;
  protected readonly error = this.facade.error;
  protected readonly lead = this.facade.lead;
  protected readonly avatarPhoto = this.facade.avatarPhoto;
  protected readonly presence = this.facade.presence;
  protected readonly presenceLabel = this.facade.presenceLabel;
  protected readonly confirming = this.facade.confirming;
  protected readonly convertedNotice = this.facade.convertedNotice;
  protected readonly showLogForm = this.facade.showLogForm;
  protected readonly timeline = this.facade.timeline;
  protected readonly touchCount = this.facade.touchCount;
  protected readonly chip = this.facade.chip;
  protected readonly next = this.facade.next;
  protected readonly isDownline = this.facade.isDownline;
  protected readonly daysInStage = this.facade.daysInStage;
  protected readonly stuckDuration = this.facade.stuckDuration;

  protected readonly confirmingLost = signal(false);
  protected readonly timelineFilter = signal<TimelineFilter>('all');
  protected readonly timelineLimit = signal(8);

  protected readonly pageTitle = computed(() => this.names());

  protected readonly stage = computed<ProspectStage>(() => (
    (this.lead()?.status?.stage ?? 'New') as ProspectStage
  ));

  protected readonly stageTone = computed(() => this.stageToneFor(this.stage()));

  protected readonly stageProgressLabel = computed(() => {
    const index = STAGE_ORDER.indexOf(this.stage());
    return index < 0 ? 'Closed' : `Step ${index + 1} of ${STAGE_ORDER.length}`;
  });

  protected readonly isClosed = computed(() => this.stage() === 'Closed');

  protected readonly canContact = computed(() => (
    Boolean(this.lead()?.prospectPhone) && this.lead()?.consentToContact !== false
  ));

  protected readonly telHref = computed(() => (
    `tel:${String(this.lead()?.prospectPhone ?? '').replace(/[^\d+]/g, '')}`
  ));

  protected readonly waHref = computed(() => (
    `https://wa.me/${this.whatsappNumber(String(this.lead()?.prospectPhone ?? '').replace(/\D/g, ''))}`
  ));

  protected readonly emailHref = computed(() => (
    this.lead()?.prospectEmail ? `mailto:${this.lead()?.prospectEmail}` : ''
  ));

  protected readonly stageSegments = computed<Array<{ stage: ProspectStage; state: StageState }>>(() => {
    const index = STAGE_ORDER.indexOf(this.stage());
    return STAGE_ORDER.map((stage, position) => ({
      stage,
      state: index < 0
        ? 'upcoming'
        : position < index
          ? 'done'
          : position === index
            ? 'current'
            : 'upcoming',
    }));
  });

  protected readonly timelineCounts = computed(() => {
    const rows = this.timeline();
    return {
      all: rows.length,
      comm: rows.filter((row) => row.kind === 'comm').length,
      stage: rows.filter((row) => row.kind === 'stage').length,
    };
  });

  protected readonly filteredTimeline = computed(() => {
    const rows = this.timeline();
    switch (this.timelineFilter()) {
      case 'comm': return rows.filter((row) => row.kind === 'comm');
      case 'stage': return rows.filter((row) => row.kind === 'stage');
      default: return rows;
    }
  });

  protected readonly visibleTimeline = computed(() => (
    this.filteredTimeline().slice(0, this.timelineLimit())
  ));

  protected readonly hasMoreTimeline = computed(() => (
    this.filteredTimeline().length > this.timelineLimit()
  ));

  protected readonly hiddenTimelineCount = computed(() => (
    Math.max(this.filteredTimeline().length - this.timelineLimit(), 0)
  ));

  constructor() {
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      document.body.style.overflow = this.showLogForm() ? 'hidden' : '';
    });

    this.destroyRef.onDestroy(() => {
      if (isPlatformBrowser(this.platformId)) document.body.style.overflow = '';
    });
  }

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected prospectId(): string { return this.facade.prospectId(); }
  protected names(): string { return this.facade.names(); }
  protected initials(): string { return this.facade.initials(); }
  protected canConvert(): boolean { return this.facade.canConvert(); }
  protected canClose(): boolean { return this.facade.canClose(); }
  protected isConverted(): boolean { return this.facade.isConverted(); }
  protected commIcon(type: string | undefined): string { return this.facade.commIcon(type); }
  protected reload(): void { this.facade.reload(); }
  protected followUpOverdue(comm: { followUpDate?: string; status?: string }): boolean {
    return this.facade.followUpOverdue(comm);
  }
  protected authorLabel(comm: { createdBy?: string; createdByName?: string }, ownerId: unknown): string | null {
    return this.facade.authorLabel(comm, ownerId);
  }
  protected stageAuthorLabel(
    move: Parameters<ProspectDetailFacade['stageAuthorLabel']>[0],
    ownerId: unknown,
  ): string | null {
    return this.facade.stageAuthorLabel(move, ownerId);
  }

  protected advance(stage: ProspectStage): void {
    this.facade.advance(stage);
  }

  protected convert(): void {
    this.facade.convert();
  }

  protected requestLost(): void {
    this.confirmingLost.set(true);
  }

  protected confirmLost(): void {
    if (!this.canClose()) return;
    this.confirmingLost.set(false);
    this.facade.advance('Closed');
  }

  protected openLog(): void {
    if (!this.showLogForm()) this.facade.toggleLogForm();
  }

  protected closeLog(): void {
    if (this.showLogForm()) this.facade.toggleLogForm();
  }

  protected setTimelineFilter(filter: TimelineFilter): void {
    this.timelineFilter.set(filter);
    this.timelineLimit.set(8);
  }

  protected showMoreTimeline(): void {
    this.timelineLimit.update((limit) => limit + 8);
  }

  protected outcomeTone(outcome: string | undefined): string {
    switch (outcome) {
      case 'Connected':
      case 'Booked session':
        return 'ok';
      case 'Follow-up set':
        return 'info';
      case 'Closed-lost':
        return 'bad';
      default:
        return 'warn';
    }
  }

  protected interestTone(level: string | undefined): string {
    switch (level) {
      case 'hot': return 'hot';
      case 'warm': return 'warm';
      case 'cold': return 'cold';
      default: return 'muted';
    }
  }

  protected stageToneFor(stage: ProspectStage): string {
    switch (stage) {
      case 'Contacted': return 'contacted';
      case 'Interested': return 'interested';
      case 'In Negotiation': return 'negotiation';
      case 'Converted': return 'converted';
      case 'Closed': return 'closed';
      default: return 'new';
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.showLogForm()) {
      this.closeLog();
      return;
    }
    if (this.confirmingLost()) {
      this.confirmingLost.set(false);
      return;
    }
    if (this.confirming()) {
      this.confirming.set(false);
    }
  }

  private whatsappNumber(digits: string): string {
    if (digits.length === 11 && digits.startsWith('0')) return `234${digits.slice(1)}`;
    return digits;
  }
}
