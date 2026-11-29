import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ActivationBoardFacade } from '../state/activation-board.facade';
import { BoardMembersMobileComponent } from './board-members.component';
import { BoardOverviewMobileComponent } from './board-overview.component';
import { BoardPlaybookMobileComponent } from './board-playbook.component';
import { BoardToolsMobileComponent } from './board-tools.component';

/** Native mobile team activation workspace. */
@Component({
  selector: 'async-activation-board-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BoardMembersMobileComponent,
    BoardOverviewMobileComponent,
    BoardPlaybookMobileComponent,
    BoardToolsMobileComponent,
    ErrorStateComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './activation-board.component.html',
  styleUrls: ['./activation-board.component.scss'],
})
export class ActivationBoardMobileComponent {
  protected readonly facade = inject(ActivationBoardFacade);

  constructor() { this.facade.ensureLoaded(); }
}
