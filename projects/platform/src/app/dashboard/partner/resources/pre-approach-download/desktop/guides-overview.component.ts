import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ProspectingGuidesFacade } from '../state/prospecting-guides.facade';

/** Desktop guide overview: library progress, next step, conversation path and shortcuts. */
@Component({
  selector: 'async-guides-overview-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './guides-overview.component.html',
  styleUrls: ['./guides-overview.component.scss'],
})
export class GuidesOverviewDesktopComponent {
  protected readonly facade = inject(ProspectingGuidesFacade);

  protected readonly quickLinks = [
    { label: 'Training center', hint: 'Build the skill behind the script.', icon: 'school', link: '/dashboard/training', tone: 'primary' },
    { label: 'Content library', hint: 'Texts and images to send.', icon: 'perm_media', link: '/dashboard/resources/ads-contents', tone: 'warm' },
    { label: 'Add prospect', hint: 'Log the real conversation.', icon: 'person_add', link: '/dashboard/prospects/new', tone: 'ok' },
    { label: 'Lead pipeline', hint: 'Follow up while it is warm.', icon: 'person_search', link: '/dashboard/prospects/pipeline', tone: 'sky' },
  ];
}
