import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../_common/avatar.component';
import type { PresenceStatus } from '../../../../core/presence/presence.service';
import type { ProspectLead, ProspectStage } from '../../prospects/lead-pipeline/lead.models';

export type ProspectReminder = {
  bucket: 'overdue' | 'today' | 'upcoming';
  date: string;
  daysOverdue: number;
};

export type ProspectCardRow = {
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
  reminder: ProspectReminder | null;
  consentMissing: boolean;
  canContact: boolean;
  telHref: string;
  waHref: string;
};

/** Native mobile prospect card with stage, follow-up and contact actions. */
@Component({
  selector: 'async-pipeline-prospect-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatIconModule, RouterModule, AvatarComponent],
  templateUrl: './prospect-card.component.html',
  styleUrls: ['./prospect-card.component.scss'],
})
export class ProspectCardComponent {
  readonly row = input.required<ProspectCardRow>();
}
