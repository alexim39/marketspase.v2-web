import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ActivationBoardFacade } from '../state/activation-board.facade';

interface BoardTool {
  label: string;
  hint: string;
  icon: string;
  link: string;
  tone: 'primary' | 'sky' | 'ok' | 'warm';
}

/** Mobile activation tools: board actions and team shortcuts. */
@Component({
  selector: 'async-board-tools-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './board-tools.component.html',
  styleUrls: ['./board-tools.component.scss'],
})
export class BoardToolsMobileComponent {
  protected readonly facade = inject(ActivationBoardFacade);

  protected readonly tools: BoardTool[] = [
    { label: 'Team hub', hint: 'The full team command centre', icon: 'groups', link: '/dashboard/team', tone: 'primary' },
    { label: 'New member tasks', hint: 'Welcome the newest joins', icon: 'how_to_reg', link: '/dashboard/team/handoffs', tone: 'warm' },
    { label: 'My partners', hint: 'Open a partner dossier', icon: 'badge', link: '/dashboard/mentorship/partners/my-partners', tone: 'sky' },
    { label: 'Team tree', hint: 'Explore the downline', icon: 'account_tree', link: '/dashboard/network/tree', tone: 'ok' },
    { label: 'Levels view', hint: 'See the generation chart', icon: 'layers', link: '/dashboard/network/org', tone: 'primary' },
    { label: 'My teams', hint: 'Purpose teams you lead', icon: 'diversity_3', link: '/dashboard/mentorship/team/members', tone: 'sky' },
    { label: 'Start a team', hint: 'Organise around a purpose', icon: 'group_add', link: '/dashboard/mentorship/team/new', tone: 'ok' },
    { label: 'Ask Ora', hint: 'Your AI coaching partner', icon: 'auto_awesome', link: '/dashboard/ora', tone: 'warm' },
  ];
}
