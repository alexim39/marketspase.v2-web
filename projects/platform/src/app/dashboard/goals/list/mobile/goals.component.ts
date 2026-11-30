import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, HostListener, inject, OnInit, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { GoalComposerFormComponent } from '../composer/goal-composer.component';
import { GoalKind } from '../../../../core/goals/goal.models';
import { GoalFilter, GoalsFacade } from '../state/goals.facade';

/** Native mobile personal goal-setting workspace. */
@Component({
  selector: 'async-goals-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GoalComposerFormComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './goals.component.html',
  styleUrls: ['./goals.component.scss'],
})
export class GoalsMobileComponent implements OnInit {
  protected readonly facade = inject(GoalsFacade);
  protected readonly filters = computed<Array<{ id: GoalFilter; label: string; count: number }>>(() => {
    const counts = this.facade.counts();
    return [
      { id: 'all', label: 'All', count: counts.all },
      { id: 'active', label: 'Active', count: counts.active },
      { id: 'behind', label: 'Behind', count: counts.behind },
      { id: 'complete', label: 'Complete', count: counts.complete },
      { id: 'closed', label: 'Closed', count: counts.closed },
    ];
  });
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('goalSheet');

  constructor() {
    effect(() => {
      if (!this.facade.composerOpen()) return;
      queueMicrotask(() => this.sheet()?.nativeElement.focus());
    });
  }

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  @HostListener('document:keydown.escape')
  protected closeOverlays(): void {
    if (this.facade.composerOpen()) {
      this.facade.closeComposer();
      return;
    }
    if (this.facade.confirmDeleteId()) this.facade.cancelDelete();
  }

  protected scrollToTrends(): void {
    document.getElementById('goals-trends')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected quickCreate(kind: GoalKind): void {
    this.facade.openCreate(kind);
  }
}
