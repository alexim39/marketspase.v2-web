import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ProspectLead, ProspectStage } from '../../lead-pipeline/lead.models';
import { PipelineBoardFacade } from '../state/pipeline-board.facade';
import { PipelineBoardCardComponent } from './board-card.component';

/** Native desktop prospect board — visual Kanban with drag and quick moves. */
@Component({
  selector: 'async-pipeline-board-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DragDropModule,
    ErrorStateComponent,
    MatIconModule,
    PageSkeletonComponent,
    PipelineBoardCardComponent,
    RouterModule,
  ],
  templateUrl: './board.component.html',
  styleUrls: ['./board.component.scss'],
})
export class PipelineBoardDesktopComponent implements OnInit {
  protected readonly board = inject(PipelineBoardFacade);

  ngOnInit(): void {
    this.board.ensureLoaded();
  }

  protected onSearch(value: string): void {
    this.board.search.set(value);
  }

  protected onDrop(event: CdkDragDrop<ProspectLead[]>, stage: ProspectStage): void {
    this.board.drop(event, stage);
  }

  protected stuckInColumn(cards: ProspectLead[]): number {
    return cards.filter((lead) => !!this.board.stuckOf(lead)).length;
  }

  protected scrollToStage(stage: ProspectStage): void {
    if (typeof document === 'undefined') return;
    const board = document.querySelector<HTMLElement>('.board-scroll');
    const column = document.getElementById(this.board.columnId(stage));
    if (!board || !column) return;
    board.scrollTo({ left: Math.max(0, column.offsetLeft - 12), behavior: 'smooth' });
  }
}
