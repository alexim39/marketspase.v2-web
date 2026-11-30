import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { TrainingListBase } from './training-list.base';

/**
 * Academy catalogue — a desktop learning library with search, filters,
 * sorting, bookmarks, recent history and a focused "continue" feature.
 *
 * Shared state lives in TrainingListBase so the native mobile view stays in
 * sync with the same API, filters and saved courses.
 */
@Component({
  selector: 'async-training-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './training-list.component.html',
  styleUrls: ['./training-list.component.scss'],
})
export class TrainingListComponent extends TrainingListBase {}
