import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { TeamHubFacade } from '../state/team-hub.facade';

interface GrowTool {
  label: string;
  hint: string;
  icon: string;
  link: string;
  tone: 'primary' | 'sky' | 'ok' | 'warm';
}

/** Mobile grow tab: team-building shortcuts and playbook. */
@Component({
  selector: 'async-team-grow-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './team-grow.component.html',
  styleUrls: ['./team-grow.component.scss'],
})
export class TeamGrowMobileComponent {
  protected readonly facade = inject(TeamHubFacade);

  protected readonly tools: GrowTool[] = [
    { label: 'Activation board', hint: 'Work every member next step', icon: 'assignment_ind', link: '/dashboard/mentorship/team/activation', tone: 'primary' },
    { label: 'New member tasks', hint: 'Welcome the newest joins', icon: 'how_to_reg', link: '/dashboard/team/handoffs', tone: 'warm' },
    { label: 'My partners', hint: 'Open a partner dossier', icon: 'groups', link: '/dashboard/mentorship/partners/my-partners', tone: 'sky' },
    { label: 'Team tree', hint: 'Explore your downline', icon: 'account_tree', link: '/dashboard/network/tree', tone: 'ok' },
    { label: 'Levels view', hint: 'See the generation chart', icon: 'layers', link: '/dashboard/network/org', tone: 'primary' },
    { label: 'My teams', hint: 'Purpose teams you lead', icon: 'diversity_3', link: '/dashboard/mentorship/team/members', tone: 'sky' },
    { label: 'Start a team', hint: 'Organise around a purpose', icon: 'group_add', link: '/dashboard/mentorship/team/new', tone: 'ok' },
    { label: 'Ask Ora', hint: 'Your AI team coach', icon: 'auto_awesome', link: '/dashboard/ora', tone: 'warm' },
  ];
}
