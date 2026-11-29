import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../../../_common/avatar.component';
import { ActivationBoardFacade } from '../state/activation-board.facade';

/** Desktop activation overview: training coverage, priority queue and rhythm. */
@Component({
  selector: 'async-board-overview-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, MatIconModule, RouterModule],
  templateUrl: './board-overview.component.html',
  styleUrls: ['./board-overview.component.scss'],
})
export class BoardOverviewDesktopComponent {
  protected readonly facade = inject(ActivationBoardFacade);

  protected percent(count: number): number {
    const total = this.facade.trainingStats().total;
    return total ? Math.round((count / total) * 100) : 0;
  }
}
