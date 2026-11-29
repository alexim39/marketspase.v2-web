import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../_common/avatar.component';
import type { PresenceStatus } from '../../../core/presence/presence.service';
import {
  nextStage,
  ProspectCommunication,
  ProspectDetail,
  ProspectLead,
  ProspectStage,
  StageHistoryEntry,
  STAGE_ORDER,
} from '../prospects/lead-pipeline/lead.models';

export type PipelineInspectorReminder = {
  bucket: 'overdue' | 'today' | 'upcoming';
  date: string;
  daysOverdue: number;
};

type InspectorActivity =
  | { kind: 'comm'; at: string; comm: ProspectCommunication }
  | { kind: 'stage'; at: string; move: StageHistoryEntry };

/** Desktop lead inspector for the pipeline desk. */
@Component({
  selector: 'async-pipeline-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, TitleCasePipe, MatButtonModule, MatIconModule, RouterModule, AvatarComponent],
  templateUrl: './pipeline-inspector.component.html',
  styleUrls: ['./pipeline-inspector.component.scss'],
})
export class PipelineInspectorComponent {
  readonly lead = input<ProspectLead | null>(null);
  readonly detail = input<ProspectDetail | null>(null);
  readonly reminder = input<PipelineInspectorReminder | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly closable = input(false);
  readonly photo = input<string | null>(null);
  readonly presence = input<PresenceStatus>(null);

  readonly closed = output<void>();
  readonly retry = output<void>();

  protected readonly name = computed(() => {
    const lead = this.lead();
    if (!lead) return 'Prospect';
    return `${lead.prospectName ?? ''} ${lead.prospectSurname ?? ''}`.trim() || 'Unnamed prospect';
  });

  protected readonly initials = computed(() => {
    const lead = this.lead();
    if (!lead) return '?';
    const parts = [lead.prospectName, lead.prospectSurname]
      .filter((part): part is string => Boolean(part?.trim()));
    if (parts.length === 0) return '?';
    return parts.slice(0, 2).map((part) => part.trim().charAt(0).toUpperCase()).join('');
  });

  protected readonly stage = computed<ProspectStage>(() => (
    (this.lead()?.status?.stage ?? 'New') as ProspectStage
  ));

  protected readonly stageTone = computed(() => this.toneFor(this.stage()));

  protected readonly isClosed = computed(() => this.stage() === 'Closed');
  protected readonly isConverted = computed(() => this.stage() === 'Converted');

  protected readonly stageProgressLabel = computed(() => {
    const index = STAGE_ORDER.indexOf(this.stage());
    return index < 0 ? 'Closed' : `Step ${index + 1} of ${STAGE_ORDER.length}`;
  });

  protected readonly stageSegments = computed(() => {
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

  protected readonly nextStageLabel = computed(() => nextStage(this.stage()));

  protected readonly phone = computed(() => String(this.lead()?.prospectPhone ?? ''));
  protected readonly email = computed(() => String(this.lead()?.prospectEmail ?? ''));
  protected readonly source = computed(() => this.lead()?.prospectSource || 'Direct');
  protected readonly notes = computed(() => this.lead()?.notes?.trim() ?? '');
  protected readonly relationship = computed(() => this.lead()?.relationship ?? '—');
  protected readonly priority = computed(() => this.lead()?.priority ?? '—');
  protected readonly bestTime = computed(() => this.lead()?.bestTimeToCall ?? '—');
  protected readonly joined = computed(() => this.lead()?.createdAt ?? null);
  protected readonly consentGiven = computed(() => this.lead()?.consentToContact !== false);

  protected readonly canContact = computed(() => (
    Boolean(this.phone()) && this.consentGiven()
  ));

  protected readonly telHref = computed(() => (
    `tel:${this.phone().replace(/[^\d+]/g, '')}`
  ));

  protected readonly waHref = computed(() => {
    const digits = this.phone().replace(/\D/g, '');
    const number = digits.length === 11 && digits.startsWith('0')
      ? `234${digits.slice(1)}`
      : digits;
    return `https://wa.me/${number}`;
  });

  protected readonly emailHref = computed(() => (
    this.email() ? `mailto:${this.email()}` : ''
  ));

  protected readonly daysInStage = computed(() => {
    const lead = this.lead();
    const raw = lead?.status?.stageEnteredAt ?? lead?.updatedAt ?? lead?.createdAt;
    if (!raw) return 0;
    return Math.max(0, Math.floor((Date.now() - new Date(raw).getTime()) / 86400000));
  });

  protected readonly touchCount = computed(() => (
    this.detail()?.communications?.length ?? this.lead()?.communications?.length ?? 0
  ));

  protected readonly lastTouch = computed(() => {
    const comms = this.detail()?.communications ?? [];
    if (comms.length === 0) return null;
    return [...comms]
      .filter((comm) => Boolean(comm.date))
      .sort((a, b) => new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime())[0]?.date ?? null;
  });

  protected readonly reminderLabel = computed(() => {
    const reminder = this.reminder();
    if (!reminder) return '';
    if (reminder.bucket === 'overdue') return `${reminder.daysOverdue} days overdue`;
    if (reminder.bucket === 'today') return 'Follow up today';
    return 'Upcoming follow-up';
  });

  protected readonly activity = computed<InspectorActivity[]>(() => {
    const detail = this.detail();
    if (!detail) return [];
    const rows: InspectorActivity[] = [
      ...((detail.communications ?? []) as ProspectCommunication[]).map((comm) => ({
        kind: 'comm' as const,
        at: comm.date ?? '',
        comm,
      })),
      ...((detail.stageHistory ?? []) as StageHistoryEntry[]).map((move) => ({
        kind: 'stage' as const,
        at: move.at ?? '',
        move,
      })),
    ];
    return rows
      .sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime())
      .slice(0, 4);
  });

  protected typeTone(level: string | undefined): string {
    switch (level) {
      case 'hot': return 'hot';
      case 'warm': return 'warm';
      case 'cold': return 'cold';
      default: return 'muted';
    }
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

  protected commIcon(type: string | undefined): string {
    switch (type) {
      case 'call': return 'call';
      case 'email': return 'email';
      case 'text': return 'sms';
      case 'zoom': return 'videocam';
      case 'whatsapp': return 'chat';
      default: return 'event_note';
    }
  }

  private toneFor(stage: ProspectStage): string {
    switch (stage) {
      case 'Contacted': return 'contacted';
      case 'Interested': return 'interested';
      case 'In Negotiation': return 'negotiation';
      case 'Converted': return 'converted';
      case 'Closed': return 'closed';
      default: return 'new';
    }
  }
}
