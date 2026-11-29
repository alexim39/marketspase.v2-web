import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../../../_common/avatar.component';
import { ActivationBoardItem } from '../../../../prospects/lead-pipeline/lead.models';
import {
  ActivationBoardFacade,
  BoardFilter,
  BoardSort,
} from '../state/activation-board.facade';

/** Desktop activation queue with a master list and focused member inspector. */
@Component({
  selector: 'async-board-members-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, MatIconModule, RouterModule],
  templateUrl: './board-members.component.html',
  styleUrls: ['./board-members.component.scss'],
})
export class BoardMembersDesktopComponent {
  protected readonly facade = inject(ActivationBoardFacade);

  protected readonly filters: Array<{ id: BoardFilter; label: string }> = [
    { id: 'all', label: 'All members' },
    { id: 'needs', label: 'Members' },
    { id: 'done', label: 'Partners' },
    { id: 'risk', label: 'At risk' },
  ];

  protected readonly selectedId = signal<string | null>(null);
  protected readonly detailOpen = signal(false);

  protected readonly selectedMember = computed<ActivationBoardItem | null>(() => {
    const rows = this.facade.paged();
    return rows.find((member) => member.partnerId === this.selectedId()) ?? rows[0] ?? null;
  });

  constructor() {
    effect(() => {
      const rows = this.facade.paged();
      if (!rows.some((member) => member.partnerId === this.selectedId())) {
        this.selectedId.set(rows[0]?.partnerId ?? null);
      }
    });
  }

  protected countFor(filter: BoardFilter): number {
    return filter === 'all'
      ? this.facade.items().length
      : filter === 'needs'
        ? this.facade.needWorkCount()
        : filter === 'done'
          ? this.facade.completedCount()
          : this.facade.atRiskCount();
  }

  protected onSort(event: Event): void {
    this.backToList();
    this.facade.setSort((event.target as HTMLSelectElement).value as BoardSort);
  }

  protected selectMember(member: ActivationBoardItem): void {
    if (this.facade.checkinId() && this.facade.checkinId() !== member.partnerId) {
      this.facade.cancelCheckin();
    }
    this.selectedId.set(member.partnerId);
    this.detailOpen.set(true);
    this.focusDetailOnNarrow();
  }

  protected backToList(): void {
    if (this.facade.checkinId()) this.facade.cancelCheckin();
    this.detailOpen.set(false);
  }

  private focusDetailOnNarrow(): void {
    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 1180px)').matches) return;
    requestAnimationFrame(() => {
      document.querySelector('.workspace-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}
