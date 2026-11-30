import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { TrainingListBase } from '../training-list.base';

type MobileFilter = 'all' | 'in-progress' | 'completed' | 'bookmarks';
type MobileSheet = 'filters' | 'sort' | null;

/**
 * Native mobile Academy catalogue.
 *
 * Reuses the desktop catalogue state and service logic, but presents a
 * touch-first course library: resume card, segmented progress tabs, compact
 * course rows and bottom sheets for filters and sorting.
 */
@Component({
  selector: 'async-training-list-mobile',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './training-list-mobile.component.html',
  styleUrls: ['./training-list-mobile.component.scss'],
})
export class TrainingListMobileComponent extends TrainingListBase {
  protected readonly mobileSegments: Array<{ key: MobileFilter; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'in-progress', label: 'In progress' },
    { key: 'completed', label: 'Completed' },
    { key: 'bookmarks', label: 'Saved' },
  ];
  protected readonly sheet = signal<MobileSheet>(null);

  protected sortLabel(): string {
    return this.sorts.find((option) => option.key === this.sort())?.label ?? 'Recommended';
  }

  protected openSheet(sheet: Exclude<MobileSheet, null>): void {
    this.sheet.set(sheet);
  }

  protected closeSheet(): void {
    this.sheet.set(null);
  }

  protected chooseFilter(key: MobileFilter): void {
    this.setFilter(key);
  }

  protected chooseAnyFilter(value: string): void {
    this.setFilterValue(value);
    this.closeSheet();
  }

  protected chooseSort(value: string): void {
    this.setSort(value);
    this.closeSheet();
  }
}
