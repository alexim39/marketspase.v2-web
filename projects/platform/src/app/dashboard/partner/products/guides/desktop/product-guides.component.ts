import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  PLATFORM_ID,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { GuideReaderComponent } from './guide-reader.component';
import {
  FAQS,
  GUIDES,
  GUIDE_CATEGORIES,
  guideMatchesQuery,
  type CategoryKey,
  type Guide,
} from './guide-content';

/** Desktop guide library with a searchable index, reader and quick answers. */
@Component({
  selector: 'async-product-guides-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterModule, GuideReaderComponent],
  templateUrl: './product-guides.component.html',
  styleUrls: ['./product-guides.component.scss'],
})
export class ProductGuidesDesktopComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('guideSearch');
  private readonly readerPane = viewChild<ElementRef<HTMLElement>>('readerPane');
  private readonly faqSection = viewChild<ElementRef<HTMLElement>>('faqSection');

  protected readonly guideCount = GUIDES.length;
  protected readonly faqs = FAQS;

  protected readonly query = signal('');
  protected readonly activeCategory = signal<CategoryKey>('all');
  private readonly selectedId = signal<string>('choose');

  protected readonly categories = computed(() => GUIDE_CATEGORIES.map((category) => ({
    ...category,
    count: category.key === 'all'
      ? GUIDES.length
      : GUIDES.filter((guide) => guide.category === category.key).length,
  })));

  protected readonly activeCategoryLabel = computed(() => (
    GUIDE_CATEGORIES.find((category) => category.key === this.activeCategory())?.label ?? 'All topics'
  ));

  protected readonly filteredGuides = computed(() => {
    const query = this.query().trim().toLowerCase();
    const category = this.activeCategory();
    return GUIDES.filter((guide) => (
      (category === 'all' || guide.category === category) && guideMatchesQuery(guide, query)
    ));
  });

  protected readonly selectedGuide = computed<Guide | null>(() => {
    const rows = this.filteredGuides();
    if (rows.length === 0) return null;
    return rows.find((guide) => guide.id === this.selectedId()) ?? rows[0];
  });

  protected readonly selectedIndex = computed(() => {
    const guide = this.selectedGuide();
    if (!guide) return -1;
    return this.filteredGuides().findIndex((row) => row.id === guide.id);
  });

  protected readonly previousGuide = computed<Guide | null>(() => {
    const index = this.selectedIndex();
    return index > 0 ? this.filteredGuides()[index - 1] : null;
  });

  protected readonly nextGuide = computed<Guide | null>(() => {
    const rows = this.filteredGuides();
    const index = this.selectedIndex();
    return index >= 0 && index < rows.length - 1 ? rows[index + 1] : null;
  });

  protected readonly relatedGuides = computed<Guide[]>(() => {
    const current = this.selectedGuide();
    if (!current) return [];
    const rows = this.filteredGuides().filter((guide) => guide.id !== current.id);
    const sameTopic = rows.filter((guide) => guide.category === current.category);
    const otherTopics = rows.filter((guide) => guide.category !== current.category);
    return [...sameTopic, ...otherTopics].slice(0, 2);
  });

  protected setCategory(category: CategoryKey): void {
    this.activeCategory.set(category);
  }

  protected setQuery(value: unknown): void {
    this.query.set(String(value ?? ''));
  }

  protected clearQuery(): void {
    this.query.set('');
  }

  protected clearFilters(): void {
    this.query.set('');
    this.activeCategory.set('all');
    this.selectedId.set('choose');
  }

  protected selectGuide(id: string): void {
    this.selectedId.set(id);
    this.scrollToReader();
  }

  protected openGuide(id: string): void {
    this.selectedId.set(id);
    this.scrollToReader();
  }

  protected browseQuickAnswers(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    window.setTimeout(() => {
      const target = this.faqSection()?.nativeElement;
      if (!target) return;
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      target.focus({ preventScroll: true });
      target.scrollIntoView({ behavior, block: 'start' });
    }, 0);
  }

  @HostListener('document:keydown', ['$event'])
  protected handleShortcut(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const typing = Boolean(target?.closest('input, textarea, select, [contenteditable="true"]'));

    if (event.key === 'Escape' && this.query()) {
      this.clearQuery();
      event.preventDefault();
      return;
    }

    if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      this.searchInput()?.nativeElement.focus();
    }
  }

  private scrollToReader(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    window.setTimeout(() => {
      const target = this.readerPane()?.nativeElement;
      if (!target) return;
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      target.focus({ preventScroll: true });
      target.scrollIntoView({ behavior, block: 'start' });
    }, 0);
  }
}
