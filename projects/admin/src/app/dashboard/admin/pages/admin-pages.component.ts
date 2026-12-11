import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import { environment } from '../../../../environments/environment';
import { timeAgo } from '../../../_common/date-util';
import { ApiError, userError } from '../../../core/http/api-error';
import {
  AdminPagesService,
  AdminPublicPage,
  AdminPublicPageDetail,
} from './admin-pages.service';

type StatusFilter = 'all' | 'complete' | 'partial' | 'empty';
type ResetSection = 'hero' | 'story' | 'opportunity' | 'proof' | 'contact' | 'all';

const SECTION_ORDER: Array<Exclude<ResetSection, 'all'>> = ['hero', 'story', 'opportunity', 'proof', 'contact'];

const SECTION_LABELS: Record<ResetSection, string> = {
  hero: 'Hero',
  story: 'Story',
  opportunity: 'Opportunity',
  proof: 'Proof',
  contact: 'Contact & social',
  all: 'all page content',
};

const SECTION_ICONS: Record<Exclude<ResetSection, 'all'>, string> = {
  hero: 'auto_awesome',
  story: 'menu_book',
  opportunity: 'trending_up',
  proof: 'verified',
  contact: 'contact_phone',
};

const SECTION_FIELDS: Record<Exclude<ResetSection, 'all'>, string[]> = {
  hero: ['headline', 'subHeadline', 'heroBadge', 'businessTagline', 'jobTitle'],
  story: ['bio', 'aboutStory', 'achievements', 'locationDisplay'],
  opportunity: ['opportunityPoints', 'inviteNote'],
  proof: ['testimonial', 'videoTestimonialUrl'],
  contact: [
    'whatsappGroupLink', 'whatsappChatLink', 'whatsappCtaText',
    'displayPhone', 'displayEmail',
    'facebookPage', 'linkedinPage', 'youtubePage',
    'instagramPage', 'tiktokPage', 'twitterPage',
  ],
};

/**
 * @title Public pages - admin desk for /:username landing content.
 *
 * Moderation surface: completeness per partner, inspect full landing payload,
 * reset one section (or all) when content is inappropriate. Account hard-delete
 * stays in Admin -> Members -> erase (GDPR flow) - this desk never deletes
 * accounts, only clears page content (audited server-side).
 */
@Component({
  selector: 'async-admin-pages',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DecimalPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    PageHeaderComponent,
    PageSkeletonComponent,
  ],
  templateUrl: './admin-pages.component.html',
  styleUrls: ['./admin-pages.component.scss'],
})
export class AdminPagesComponent implements OnInit {
  private readonly pages = inject(AdminPagesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly columns = ['page', 'completeness', 'content', 'updated', 'manage'];
  protected readonly rows = signal<AdminPublicPage[]>([]);
  protected readonly total = signal(0);
  protected readonly counts = signal({ complete: 0, partial: 0, empty: 0 });
  protected readonly countsReady = signal(false);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly limit = signal(25);
  protected readonly skip = signal(0);
  protected readonly status = signal<StatusFilter>('all');
  protected readonly searchText = signal('');
  protected readonly query = signal('');
  protected readonly detail = signal<AdminPublicPageDetail | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly inspectingId = signal<string | null>(null);
  protected readonly acting = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly resetSection = signal<ResetSection>('all');
  protected readonly confirmReset = signal(false);

  protected readonly allCount = computed(() => {
    const counts = this.counts();
    return counts.complete + counts.partial + counts.empty;
  });

  protected readonly statusTabs = computed<Array<{ key: StatusFilter; label: string; count: number }>>(() => {
    const counts = this.counts();
    return [
      { key: 'all', label: 'All pages', count: this.allCount() },
      { key: 'complete', label: 'Complete', count: counts.complete },
      { key: 'partial', label: 'Partial', count: counts.partial },
      { key: 'empty', label: 'Empty', count: counts.empty },
    ];
  });

  protected readonly pageNumber = computed(() => Math.floor(this.skip() / this.limit()) + 1);
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  protected readonly pageStart = computed(() => (this.total() === 0 ? 0 : Math.min(this.skip() + 1, this.total())));
  protected readonly pageEnd = computed(() => Math.min(this.skip() + this.limit(), this.total()));

  protected readonly selectedRow = computed(() => {
    const d = this.detail();
    return d ? this.rows().find((row) => row.id === d.id) ?? null : null;
  });

  protected readonly landingSections = computed(() => {
    const landing = this.detail()?.landing ?? {};
    return SECTION_ORDER.map((key) => {
      const fields = SECTION_FIELDS[key]
        .map((field) => ({ key: field, label: this.labelOf(field), value: this.str(landing[field]) }))
        .filter((field) => field.value.trim() !== '');
      return {
        key,
        label: SECTION_LABELS[key],
        icon: SECTION_ICONS[key],
        fields,
        hasContent: fields.length > 0,
      };
    });
  });

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private inspectRequestId = 0;

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.closeDetail();
    this.pages
      .list({
        ...(this.query().trim() ? { q: this.query().trim() } : {}),
        ...(this.status() !== 'all' ? { status: this.status() } : {}),
        limit: this.limit(),
        skip: this.skip(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const items = res.data?.items ?? [];
          const total = res.data?.total ?? 0;
          if (items.length === 0 && this.skip() > 0 && total > 0) {
            this.skip.set(Math.max(0, Math.floor((total - 1) / this.limit()) * this.limit()));
            this.reload();
            return;
          }
          this.rows.set(items);
          this.total.set(total);
          this.counts.set(res.data?.counts ?? { complete: 0, partial: 0, empty: 0 });
          this.countsReady.set(true);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchText.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.query.set(value.trim());
      this.skip.set(0);
      this.reload();
    }, 300);
  }

  protected setStatus(status: StatusFilter): void {
    this.status.set(status);
    this.skip.set(0);
    this.reload();
  }

  protected setLimit(value: number | string): void {
    const next = Math.min(Math.max(Number(value) || 25, 1), 100);
    this.limit.set(next);
    this.skip.set(0);
    this.reload();
  }

  protected hasFilters(): boolean {
    return this.searchText().trim() !== '' || this.status() !== 'all';
  }

  protected clearFilters(): void {
    this.searchText.set('');
    this.query.set('');
    this.status.set('all');
    this.skip.set(0);
    this.reload();
  }

  protected page(direction: 1 | -1): void {
    this.skip.set(Math.max(0, this.skip() + direction * this.limit()));
    this.reload();
  }

  protected ageOf(row: AdminPublicPage): string {
    return row.updatedAt ? timeAgo(new Date(row.updatedAt)) : '-';
  }

  protected completenessLabel(row: AdminPublicPage): string {
    if (row.completeness >= 80) return 'Complete';
    if (row.completeness > 0) return 'Partial';
    return 'Empty';
  }

  protected completenessTone(value: number): string {
    if (value >= 80) return 'ok';
    if (value > 0) return 'warn';
    return 'bad';
  }

  protected publicPageUrl(username: string): string {
    const base = String(environment.storeUrl ?? '').replace(/\/+$/, '') || 'https://store.marketspase.com';
    return username ? `${base}/lead/${encodeURIComponent(username)}` : base;
  }

  protected str(v: unknown): string {
    if (Array.isArray(v)) {
      return v.map((item) => String(item ?? '').trim()).filter(Boolean).join(' · ');
    }
    return v === undefined || v === null ? '' : String(v).trim();
  }

  protected labelOf(key: string): string {
    return key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
  }

  protected sectionLabel(section: ResetSection): string {
    return SECTION_LABELS[section] ?? 'all page content';
  }

  protected beginReset(section: ResetSection): void {
    this.resetSection.set(section);
    this.actionError.set(null);
    this.confirmReset.set(true);
    this.reveal('page-reset-confirm');
  }

  protected cancelReset(): void {
    this.confirmReset.set(false);
  }

  protected inspect(row: AdminPublicPage): void {
    const requestId = ++this.inspectRequestId;
    this.inspectingId.set(row.id);
    this.detailLoading.set(true);
    this.error.set(null);
    this.actionError.set(null);
    this.confirmReset.set(false);
    this.detail.set(null);
    this.pages
      .inspect(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (requestId !== this.inspectRequestId) return;
          this.inspectingId.set(null);
          this.detailLoading.set(false);
          if (!res.data) {
            this.error.set('The server did not return this page.');
            return;
          }
          this.detail.set(res.data);
          this.reveal('page-review');
        },
        error: (err: ApiError) => {
          if (requestId !== this.inspectRequestId) return;
          this.inspectingId.set(null);
          this.detailLoading.set(false);
          this.error.set(userError(err));
        },
      });
  }

  protected reset(): void {
    const d = this.detail();
    if (!d || this.acting()) return;
    this.acting.set(true);
    this.actionError.set(null);
    this.pages
      .reset(d.id, this.resetSection())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.acting.set(false);
          this.confirmReset.set(false);
          this.closeDetail();
          this.notice.set(res.message ?? `/${d.username} section cleared.`);
          this.reload();
        },
        error: (err: ApiError) => {
          this.acting.set(false);
          this.actionError.set(userError(err));
        },
      });
  }

  protected closeDetail(): void {
    this.inspectRequestId += 1;
    this.inspectingId.set(null);
    this.detailLoading.set(false);
    this.detail.set(null);
    this.confirmReset.set(false);
    this.actionError.set(null);
  }

  private reveal(id: string): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }
}
