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

/** Desktop grow tab: team-building tools, playbook and AI coaching. */
@Component({
  selector: 'async-team-grow-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './team-grow.component.html',
  styleUrls: ['./team-grow.component.scss'],
})
export class TeamGrowDesktopComponent {
  protected readonly facade = inject(TeamHubFacade);

  protected readonly tools: GrowTool[] = [
    { label: 'Activation board', hint: 'Work every member next step in one queue.', icon: 'assignment_ind', link: '/dashboard/mentorship/team/activation', tone: 'primary' },
    { label: 'New member tasks', hint: 'Welcome the newest joins and check their first actions.', icon: 'how_to_reg', link: '/dashboard/team/handoffs', tone: 'warm' },
    { label: 'My partners', hint: 'Open a partner dossier for deeper coaching.', icon: 'groups', link: '/dashboard/mentorship/partners/my-partners', tone: 'sky' },
    { label: 'Team tree', hint: 'See the downline structure and find quiet branches.', icon: 'account_tree', link: '/dashboard/network/tree', tone: 'ok' },
    { label: 'Levels view', hint: 'Review the generation chart and depth.', icon: 'layers', link: '/dashboard/network/org', tone: 'primary' },
    { label: 'My teams', hint: 'Purpose teams you lead across the community.', icon: 'diversity_3', link: '/dashboard/mentorship/team/members', tone: 'sky' },
    { label: 'Start a team', hint: 'Organise a new purpose team around a goal.', icon: 'group_add', link: '/dashboard/mentorship/team/new', tone: 'ok' },
    { label: 'Ask Ora', hint: 'Get an AI read on where the team needs you.', icon: 'auto_awesome', link: '/dashboard/ora', tone: 'warm' },
  ];
}
