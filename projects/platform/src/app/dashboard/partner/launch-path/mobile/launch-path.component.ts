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

/**
 * @title Launch path — native mobile guided journey.
 *
 * A progress-ring hero, the single next step, and an expandable timeline with
 * completed / current / upcoming states. The compact Home card and desktop
 * page keep their existing components.
 */
@Component({
  selector: 'async-launch-path-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './launch-path.component.html',
  styleUrls: ['./launch-path.component.scss'],
})
export class LaunchPathMobileComponent implements OnInit {
  private readonly path = inject(LaunchPathService);
  private readonly events = inject(FeatureEventsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly state = signal<LaunchPathState | null>(null);
  protected readonly filter = signal<MilestoneFilter>('all');
  protected readonly expandedKey = signal<string | null>(null);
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
          const current = path.next
            ?? path.milestones.find((milestone) => !milestone.done)
            ?? path.milestones[0]
            ?? null;
          this.expandedKey.set(current?.key ?? null);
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
    if (filter === 'done') {
      if (!visible.some((milestone) => milestone.key === this.expandedKey())) {
        this.expandedKey.set(visible[0]?.key ?? null);
      }
      return;
    }
    const focus = visible.find((milestone) => milestone.current)
      ?? visible.find((milestone) => !milestone.done)
      ?? visible[0];
    this.expandedKey.set(focus?.key ?? null);
  }

  protected toggleMilestone(milestone: LaunchMilestone): void {
    this.expandedKey.set(this.expandedKey() === milestone.key ? null : milestone.key);
  }

  protected stepNumber(milestone: LaunchMilestone): number {
    const path = this.state();
    if (!path) return 0;
    return path.milestones.findIndex((item) => item.key === milestone.key) + 1;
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
}
