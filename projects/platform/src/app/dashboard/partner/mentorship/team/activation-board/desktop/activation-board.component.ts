import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ActivationBoardFacade } from '../state/activation-board.facade';
import { BoardMembersDesktopComponent } from './board-members.component';
import { BoardOverviewDesktopComponent } from './board-overview.component';
import { BoardPlaybookDesktopComponent } from './board-playbook.component';
import { BoardToolsDesktopComponent } from './board-tools.component';

/** Desktop team activation command centre. */
@Component({
  selector: 'async-activation-board-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BoardMembersDesktopComponent,
    BoardOverviewDesktopComponent,
    BoardPlaybookDesktopComponent,
    BoardToolsDesktopComponent,
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './activation-board.component.html',
  styleUrls: ['./activation-board.component.scss'],
})
export class ActivationBoardDesktopComponent {
  protected readonly facade = inject(ActivationBoardFacade);

  constructor() { this.facade.ensureLoaded(); }
}
