import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { TrainingService } from '../../../core/training/training.service';
import { CourseSummary, TrainingMilestone } from '../../../core/training/training.models';
import { ApiError, userError } from '../../../core/http/api-error';

type CourseFilter = 'all' | 'in-progress' | 'completed' | 'elective' | 'bookmarks' | 'recent' | TrainingMilestone;
type CourseSort = 'recommended' | 'progress' | 'shortest' | 'newest' | 'title';
type CourseView = 'grid' | 'list';

const FILTERS: Array<{ key: CourseFilter; label: string }> = [
  { key: 'all', label: 'All courses' },
  { key: 'in-progress', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
  { key: 'ipo', label: 'IPO' },
  { key: 'qsg', label: 'QSG' },
  { key: 'smo', label: 'SMO' },
  { key: 'leadership', label: 'Leadership' },
  { key: 'elective', label: 'Electives' },
  { key: 'bookmarks', label: 'Bookmarks' },
  { key: 'recent', label: 'Recently viewed' },
];

const PROGRESS_FILTERS: CourseFilter[] = ['all', 'in-progress', 'completed'];
const TRACK_FILTERS: CourseFilter[] = ['ipo', 'qsg', 'smo', 'leadership', 'elective'];
const SAVED_FILTERS: CourseFilter[] = ['bookmarks', 'recent'];

const SORTS: Array<{ key: CourseSort; label: string }> = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'progress', label: 'Most progress' },
  { key: 'shortest', label: 'Shortest first' },
  { key: 'newest', label: 'Newest' },
  { key: 'title', label: 'Title A–Z' },
];

const BOOKMARK_KEY = 'dp-library-bookmarks';
const RECENT_KEY = 'dp-library-recent';

/**
 * Academy catalogue — a desktop learning library with search, filters,
 * sorting, bookmarks, recent history and a focused "continue" feature.
 */
@Component({
  selector: 'async-training-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './training-list.component.html',
  styleUrls: ['./training-list.component.scss'],
})
export class TrainingListComponent implements OnInit {
  private readonly training = inject(TrainingService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly courses = signal<CourseSummary[]>([]);
  protected readonly query = signal('');
  protected readonly filter = signal<CourseFilter>('all');
  protected readonly sort = signal<CourseSort>('recommended');
  protected readonly view = signal<CourseView>('grid');
  protected readonly bookmarks = signal<Set<string>>(new Set());
  protected readonly recent = signal<string[]>([]);

  protected readonly filters = FILTERS;
  protected readonly sorts = SORTS;
  protected readonly progressFilters = PROGRESS_FILTERS;
  protected readonly trackFilters = TRACK_FILTERS;
  protected readonly savedFilters = SAVED_FILTERS;

  protected readonly filtered = computed(() => {
    const needle = this.query().trim().toLowerCase();
    const filter = this.filter();
    const bookmarks = this.bookmarks();
    const recent = this.recent();
    const matches = this.courses().filter((course) => {
      if (filter === 'bookmarks' && !bookmarks.has(course.id)) return false;
      if (filter === 'recent' && !recent.includes(course.id)) return false;
      if (filter === 'in-progress' && !(course.percent > 0 && !course.certified)) return false;
      if (filter === 'completed' && !course.certified) return false;
      if (filter === 'elective' && course.milestone) return false;
      if (['ipo', 'qsg', 'smo', 'leadership'].includes(filter) && course.milestone !== filter) return false;
      if (!needle) return true;
      return `${course.title} ${course.tagline} ${course.description}`.toLowerCase().includes(needle);
    });
    if (filter === 'recent') {
      return [...matches].sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
    }
    return matches;
  });

  protected readonly sorted = computed(() => {
    const list = [...this.filtered()];
    if (this.filter() === 'recent' && this.sort() === 'recommended') return list;
    switch (this.sort()) {
      case 'progress':
        return list.sort((a, b) => b.percent - a.percent || a.title.localeCompare(b.title));
      case 'shortest':
        return list.sort((a, b) => a.estimatedMinutes - b.estimatedMinutes || a.title.localeCompare(b.title));
      case 'newest':
        return list.sort((a, b) => this.timestamp(b.publishedAt) - this.timestamp(a.publishedAt));
      case 'title':
        return list.sort((a, b) => a.title.localeCompare(b.title));
      default:
        return list.sort((a, b) => {
          const rank = (course: CourseSummary): number => (
            course.percent > 0 && !course.certified ? 0 : course.certified ? 2 : 1
          );
          return rank(a) - rank(b) || b.percent - a.percent || a.title.localeCompare(b.title);
        });
    }
  });

  protected readonly totalLessons = computed(() => this.courses().reduce((total, course) => total + course.lessons, 0));
  protected readonly completedLessons = computed(() => this.courses().reduce((total, course) => total + course.done, 0));
  protected readonly certifiedCount = computed(() => this.courses().filter((course) => course.certified).length);
  protected readonly inProgressCount = computed(() => (
    this.courses().filter((course) => course.percent > 0 && !course.certified).length
  ));
  protected readonly overallPercent = computed(() => {
    const courses = this.courses();
    if (courses.length === 0) return 0;
    return Math.round(courses.reduce((total, course) => total + course.percent, 0) / courses.length);
  });
  protected readonly nextCourse = computed<CourseSummary | null>(() => {
    const courses = this.courses();
    const inProgress = courses
      .filter((course) => course.percent > 0 && !course.certified)
      .sort((a, b) => b.percent - a.percent)[0];
    return inProgress ?? courses.find((course) => !course.certified) ?? courses[0] ?? null;
  });
  protected readonly hasActiveFilters = computed(() => this.filter() !== 'all' || this.query().trim().length > 0);
  protected readonly filterLabel = computed(() => (
    this.filters.find((item) => item.key === this.filter())?.label ?? 'All courses'
  ));

  ngOnInit(): void {
    this.bookmarks.set(this.loadBookmarks());
    this.recent.set(this.loadRecent());
    this.reload();
  }

  protected reload(): void {
    if (this.courses().length > 0) this.refreshing.set(true);
    else this.loading.set(true);
    this.error.set(null);
    this.training.courses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.courses.set(response.data ?? []);
          this.loading.set(false);
          this.refreshing.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(userError(err));
          this.loading.set(false);
          this.refreshing.set(false);
        },
      });
  }

  protected courseLink(course: CourseSummary): (string | number)[] {
    return ['/dashboard/training/courses', course.id];
  }

  protected isBookmarked(id: string): boolean {
    return this.bookmarks().has(id);
  }

  protected toggleBookmark(id: string): void {
    this.bookmarks.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      this.saveBookmarks(next);
      return next;
    });
  }

  protected markRecent(id: string): void {
    this.recent.update((list) => {
      const next = [id, ...list.filter((item) => item !== id)].slice(0, 10);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* storage may be disabled */ }
      return next;
    });
  }

  protected setFilter(filter: CourseFilter): void {
    this.filter.set(filter);
  }

  protected setFilterValue(value: string): void {
    const match = this.filters.find((item) => item.key === value);
    if (match) this.filter.set(match.key);
  }

  protected setSort(value: string): void {
    const match = this.sorts.find((item) => item.key === value);
    if (match) this.sort.set(match.key);
  }

  protected setView(view: CourseView): void {
    this.view.set(view);
  }

  protected countFor(key: CourseFilter): number {
    const courses = this.courses();
    const bookmarks = this.bookmarks();
    const recent = this.recent();
    switch (key) {
      case 'all': return courses.length;
      case 'in-progress': return courses.filter((course) => course.percent > 0 && !course.certified).length;
      case 'completed': return courses.filter((course) => course.certified).length;
      case 'bookmarks': return courses.filter((course) => bookmarks.has(course.id)).length;
      case 'recent': return courses.filter((course) => recent.includes(course.id)).length;
      case 'elective': return courses.filter((course) => !course.milestone).length;
      default: return courses.filter((course) => course.milestone === key).length;
    }
  }

  protected emptyTitle(): string {
    if (this.filter() === 'bookmarks') return 'No bookmarked courses yet';
    if (this.filter() === 'recent') return 'Nothing viewed recently';
    return 'No courses match this view';
  }

  protected emptyMessage(): string {
    if (this.filter() === 'bookmarks') return 'Use the bookmark button on a course to save it here for later.';
    if (this.filter() === 'recent') return 'Courses you open will appear here so you can pick them up again quickly.';
    return 'Try another filter or clear your search. New courses appear here as soon as they are published.';
  }

  protected clearFilters(): void {
    this.query.set('');
    this.filter.set('all');
  }

  protected trackLabel(course: CourseSummary): string {
    return course.milestone ? `${course.milestone.toUpperCase()} track` : 'Elective';
  }

  protected filterIcon(key: CourseFilter): string {
    switch (key) {
      case 'in-progress': return 'play_circle';
      case 'completed': return 'verified';
      case 'ipo': return 'looks_one';
      case 'qsg': return 'looks_two';
      case 'smo': return 'groups';
      case 'leadership': return 'workspace_premium';
      case 'elective': return 'menu_book';
      case 'bookmarks': return 'bookmark';
      case 'recent': return 'history';
      default: return 'auto_stories';
    }
  }

  protected filterLabelFor(key: CourseFilter): string {
    return this.filters.find((item) => item.key === key)?.label ?? 'Courses';
  }

  protected cta(course: CourseSummary): string {
    if (course.certified) return 'Review course';
    if (course.percent > 0) return 'Continue';
    return 'Start course';
  }

  protected statusLabel(course: CourseSummary): string {
    if (course.certified) return 'Certified';
    if (course.percent > 0) return `${course.percent}% complete`;
    return 'Not started';
  }

  protected formatMinutes(minutes: number): string {
    const value = Math.max(0, Math.round(Number(minutes) || 0));
    if (value >= 60) {
      const hours = Math.floor(value / 60);
      const rest = value % 60;
      return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
    }
    return value > 0 ? `${value} min` : 'Self-paced';
  }

  protected hideCover(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }

  private timestamp(value: string | null): number {
    const time = value ? new Date(value).getTime() : 0;
    return Number.isFinite(time) ? time : 0;
  }

  private loadBookmarks(): Set<string> {
    try {
      const raw = localStorage.getItem(BOOKMARK_KEY);
      const ids = raw ? JSON.parse(raw) as unknown : [];
      return new Set(Array.isArray(ids) ? ids.map(String) : []);
    } catch { return new Set(); }
  }

  private saveBookmarks(set: Set<string>): void {
    try { localStorage.setItem(BOOKMARK_KEY, JSON.stringify([...set])); } catch { /* storage may be disabled */ }
  }

  private loadRecent(): string[] {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const ids = raw ? JSON.parse(raw) as unknown : [];
      return Array.isArray(ids) ? ids.map(String).slice(0, 10) : [];
    } catch { return []; }
  }
}
