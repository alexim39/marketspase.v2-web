import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ApiError, userError } from '../../../../core/http/api-error';
import { LaunchPathService } from '../../../../core/launch-path/launch-path.service';
import { LaunchMilestone, LaunchPathState } from '../../../../core/launch-path/launch-path.models';
import { FeatureEventsService } from '../../../../core/analytics/feature-events.service';

type MilestoneFilter = 'all' | 'todo' | 'done';

const UNLOCK_COPY: Record<string, string> = {
  verified: 'A verified email keeps account recovery and notifications secure.',
  profile: 'A complete profile helps your mentor, team and prospects reach you.',
  activation: 'Activation unlocks withdrawals and outgoing wallet transfers. Commerce, commissions and rank are open after KYC.',
  prospect: 'Your first prospect starts the pipeline and gives Ora real context to help with.',
  customer: 'A first customer proves the store and product engine with real revenue.',
  commission: 'A first commission confirms your payout path end to end.',
  recruit: 'A connected partner opens team leverage, mentoring and team commissions.',
  builder: 'Builder unlocks Level 2 team commissions and the next stage of rank progression.',
};

/**
 * @title Launch path — desktop guided workspace.
 *
 * A progress hero, selectable step navigator, milestone detail and support rail.
 * The compact Home card and mobile journey use their own components.
 */
@Component({
  selector: 'async-launch-path-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './launch-path.component.html',
  styleUrls: ['./launch-path.component.scss'],
})
export class LaunchPathDesktopComponent implements OnInit {
  private readonly path = inject(LaunchPathService);
  private readonly events = inject(FeatureEventsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly state = signal<LaunchPathState | null>(null);
  protected readonly filter = signal<MilestoneFilter>('all');
  protected readonly selectedKey = signal<string | null>(null);
  private viewTracked = false;

  protected readonly visibleMilestones = computed(() => {
    const path = this.state();
    if (!path) return [];
    switch (this.filter()) {
      case 'todo': return path.milestones.filter((milestone) => !milestone.done);
      case 'done': return path.milestones.filter((milestone) => milestone.done);
      default: return path.milestones;
    }
  });

  protected readonly selected = computed<LaunchMilestone | null>(() => {
    const path = this.state();
    if (!path) return null;
    return path.milestones.find((milestone) => milestone.key === this.selectedKey()) ?? null;
  });

  protected readonly todoCount = computed(() => (
    this.state()?.milestones.filter((milestone) => !milestone.done).length ?? 0
  ));
  protected readonly doneCount = computed(() => (
    this.state()?.milestones.filter((milestone) => milestone.done).length ?? 0
  ));
  protected readonly filteredEmpty = computed(() => this.visibleMilestones().length === 0);

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.path.load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (path) => {
          this.state.set(path);
          this.loading.set(false);
          const focus = path.next
            ?? path.milestones.find((milestone) => !milestone.done)
            ?? path.milestones[0]
            ?? null;
          this.selectedKey.set(focus?.key ?? null);
          this.revealSelectedStep();
          if (!this.viewTracked) {
            this.viewTracked = true;
            this.events.track('launch_path_view', 'launch_path', { rank: path.rank });
            if (path.percent >= 100) {
              this.events.track('launch_path_completed', 'launch_path', { rank: path.rank });
            }
          }
        },
        error: (err: ApiError) => {
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected setFilter(filter: MilestoneFilter): void {
    this.filter.set(filter);
    const visible = this.visibleMilestones();
    if (!visible.some((milestone) => milestone.key === this.selectedKey())) {
      this.selectedKey.set(visible[0]?.key ?? null);
    }
    this.revealSelectedStep();
  }

  protected selectMilestone(milestone: LaunchMilestone): void {
    this.selectedKey.set(milestone.key);
    this.revealSelectedStep();
  }

  protected stepNumber(milestone: LaunchMilestone): number {
    const path = this.state();
    if (!path) return 0;
    return path.milestones.findIndex((item) => item.key === milestone.key) + 1;
  }

  protected statusLabel(milestone: LaunchMilestone): string {
    if (milestone.done) return 'Completed';
    if (milestone.current) return 'Next up';
    return 'Upcoming';
  }

  protected statusTone(milestone: LaunchMilestone): string {
    if (milestone.done) return 'done';
    if (milestone.current) return 'current';
    return 'upcoming';
  }

  protected unlockCopy(milestone: LaunchMilestone): string {
    return UNLOCK_COPY[milestone.key]
      ?? 'This milestone moves you closer to your first commission and a stronger business foundation.';
  }

  protected prerequisite(milestone: LaunchMilestone): string {
    const path = this.state();
    if (!path || milestone.done || milestone.current) return '';
    const index = path.milestones.findIndex((item) => item.key === milestone.key);
    if (index <= 0) return '';
    for (let i = index - 1; i >= 0; i -= 1) {
      if (!path.milestones[i].done) return path.milestones[i].title;
    }
    return '';
  }

  protected ringGradient(percent: number): string {
    const value = Math.max(0, Math.min(100, Number(percent) || 0));
    if (value <= 0) return 'conic-gradient(rgba(255, 255, 255, 0.14) 0% 100%)';
    return `conic-gradient(#818cf8 0%, #4ade80 ${value}%, rgba(255, 255, 255, 0.14) ${value}% 100%)`;
  }

  protected trackNext(milestone: LaunchMilestone | null): void {
    if (!milestone) return;
    this.events.track('launch_path_next_action', 'launch_path', { milestone: milestone.key });
  }

  private revealSelectedStep(): void {
    if (typeof document === 'undefined') return;
    setTimeout(() => {
      const container = document.querySelector<HTMLElement>('.step-list');
      const active = container?.querySelector<HTMLElement>('.step-row.is-selected');
      if (!container || !active) return;
      if (container.scrollWidth <= container.clientWidth + 1) return;
      const containerRect = container.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      const delta = (activeRect.left + activeRect.width / 2) - (containerRect.left + containerRect.width / 2);
      if (Math.abs(delta) < 8) return;
      container.scrollBy({ left: delta, behavior: 'smooth' });
    }, 50);
  }
}
