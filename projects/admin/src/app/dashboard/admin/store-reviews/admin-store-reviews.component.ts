import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { AdminStoreService } from '../../../core/store-admin/admin-store.service';
import { AdminStoreReview } from '../../../core/store-admin/admin-store.models';
import { ApiError, userError } from '../../../core/http/api-error';
import { UiFeedbackService } from '../../../core/ui/ui-feedback.service';

type ReviewFilter = 'all' | 'approved' | 'hidden';

@Component({
  selector: 'async-admin-store-reviews',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    MatButtonModule,
    MatIconModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
  ],
  template: `
    <section class="reviews-page">
      <async-page-header
        eyebrow="Commerce · Store reviews"
        title="Store reviews"
        subtitle="Verified buyer reviews are published automatically. Hide abusive or policy-breaking reviews here; changes are audited."
      >
        <button mat-stroked-button type="button" (click)="load()" [disabled]="loading()">
          <mat-icon aria-hidden="true">refresh</mat-icon>
          Refresh
        </button>
      </async-page-header>

      @if (error() && reviews().length === 0) {
        <async-error-state [message]="error()!" context="store reviews">
          <button mat-stroked-button type="button" (click)="load()">Try again</button>
        </async-error-state>
      } @else {
        <div class="summary-row">
          <div class="summary-card">
            <span>Approved</span>
            <strong>{{ approvedCount() }}</strong>
          </div>
          <div class="summary-card">
            <span>Hidden</span>
            <strong>{{ hiddenCount() }}</strong>
          </div>
          <div class="summary-card">
            <span>Average rating</span>
            <strong>{{ averageRating() | number:'1.1-1' }}</strong>
          </div>
        </div>

        <div class="filter-bar" role="group" aria-label="Filter reviews">
          @for (option of filters; track option.value) {
            <button
              type="button"
              [class.is-active]="filter() === option.value"
              [attr.aria-pressed]="filter() === option.value"
              (click)="setFilter(option.value)">
              {{ option.label }}
              <span>{{ countFor(option.value) }}</span>
            </button>
          }
        </div>

        @if (loading() && reviews().length === 0) {
          <async-page-skeleton layout="cards" [rows]="3" label="store reviews" [showHeader]="false" />
        } @else if (visibleReviews().length === 0) {
          <async-empty-state
            icon="reviews"
            title="No reviews here yet"
            message="Reviews appear after customers receive their orders and choose to leave one." />
        } @else {
          <div class="review-list">
            @for (review of visibleReviews(); track review.id) {
              <article class="review-card">
                <header>
                  <span class="avatar">{{ review.customerName.slice(0, 1) }}</span>
                  <div class="identity">
                    <strong>{{ review.customerName }}</strong>
                    <small>{{ review.productName }} · {{ review.createdAt | date:'medium' }}</small>
                  </div>
                  <span class="rating"><mat-icon aria-hidden="true">star</mat-icon>{{ review.rating }}/5</span>
                  <span [class]="'status status--' + review.status">{{ review.status }}</span>
                </header>

                @if (review.title) { <h3>{{ review.title }}</h3> }
                @if (review.body) { <p>{{ review.body }}</p> }
                @if (review.media?.length) {
                  <div class="review-media">
                    @for (media of review.media; track media.url) {
                      @if (media.type === 'video') {
                        <video [src]="media.url" [poster]="media.thumbnailUrl" muted playsinline preload="metadata"></video>
                      } @else {
                        <img [src]="media.url" [alt]="'Review media for ' + review.productName" loading="lazy">
                      }
                    }
                  </div>
                }
                @if (review.partnerReply?.body) {
                  <p class="partner-reply"><strong>Partner reply:</strong> {{ review.partnerReply.body }}</p>
                }
                @if (review.hiddenReason) { <p class="reason"><strong>Hidden reason:</strong> {{ review.hiddenReason }}</p> }

                <footer>
                  @if (review.status === 'approved') {
                    @if (target()?.id === review.id) {
                      <div class="hide-bar">
                        <input
                          type="text"
                          maxlength="300"
                          [value]="reason()"
                          (input)="reason.set($any($event.target).value)"
                          placeholder="Reason for hiding this review"
                          aria-label="Reason for hiding this review">
                        <button mat-stroked-button type="button" (click)="cancel()">Cancel</button>
                        <button mat-flat-button color="primary" type="button" (click)="hide(review)" [disabled]="busyId() === review.id || reason().trim().length < 3">
                          {{ busyId() === review.id ? 'Hiding…' : 'Hide review' }}
                        </button>
                      </div>
                    } @else {
                      <button mat-stroked-button type="button" color="warn" (click)="askHide(review)">
                        <mat-icon aria-hidden="true">visibility_off</mat-icon>
                        Hide review
                      </button>
                    }
                  } @else {
                    <button mat-stroked-button type="button" (click)="approve(review)" [disabled]="busyId() === review.id">
                      <mat-icon aria-hidden="true">visibility</mat-icon>
                      {{ busyId() === review.id ? 'Restoring…' : 'Restore review' }}
                    </button>
                  }
                </footer>
              </article>
            }
          </div>
        }
      }
    </section>
  `,
  styles: [`
    .reviews-page { display: flex; flex-direction: column; gap: 14px; padding-bottom: 32px; }
    .summary-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .summary-card { padding: 13px 14px; border: 1px solid var(--ms-line); border-radius: var(--ms-radius-md); background: var(--ms-surface); }
    .summary-card span { display: block; color: var(--ms-text-muted); font-size: 0.72rem; font-weight: 700; text-transform: uppercase; }
    .summary-card strong { font-size: 1.3rem; }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 6px; }
    .filter-bar button { min-height: 34px; padding: 0 11px; border: 1px solid var(--ms-line); border-radius: 999px; background: var(--ms-surface); color: var(--ms-text-muted); font-size: 0.78rem; font-weight: 600; cursor: pointer; }
    .filter-bar button.is-active { border-color: var(--ms-primary); background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .filter-bar button span { margin-left: 4px; font-weight: 800; }
    .review-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 10px; }
    .review-card { display: flex; flex-direction: column; gap: 8px; padding: 14px; border: 1px solid var(--ms-line); border-radius: var(--ms-radius-md); background: var(--ms-surface); }
    .review-card header { display: flex; align-items: center; gap: 8px; }
    .avatar { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--ms-primary-soft); color: var(--ms-primary-strong); font-weight: 800; flex: none; }
    .identity { display: flex; flex-direction: column; min-width: 0; }
    .identity strong { font-size: 0.82rem; }
    .identity small { color: var(--ms-text-muted); font-size: 0.68rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rating { display: inline-flex; align-items: center; gap: 2px; margin-left: auto; font-size: 0.72rem; font-weight: 800; color: var(--ms-warning); }
    .rating mat-icon { width: 14px; height: 14px; font-size: 14px; }
    .status { padding: 2px 7px; border-radius: 999px; font-size: 0.6rem; font-weight: 800; text-transform: uppercase; }
    .status--approved { background: var(--ms-success-soft); color: var(--ms-success); }
    .status--hidden { background: var(--ms-warning-soft); color: var(--ms-warning); }
    .review-card h3 { margin: 0; font-size: 0.88rem; }
    .review-card p { margin: 0; color: var(--ms-text-muted); font-size: 0.78rem; line-height: 1.45; }
    .review-media { display: flex; flex-wrap: wrap; gap: 4px; }
    .review-media img, .review-media video { width: 48px; height: 48px; object-fit: cover; border-radius: 6px; border: 1px solid var(--ms-line); }
    .reason { color: var(--ms-warning) !important; }
    .partner-reply { padding: 8px 10px; border-left: 2px solid var(--ms-primary); border-radius: 0 8px 8px 0; background: var(--ms-primary-soft); color: var(--ms-text) !important; font-size: 0.8rem !important; }
    .review-card footer { margin-top: auto; padding-top: 6px; }
    .hide-bar { display: flex; gap: 5px; align-items: center; }
    .hide-bar input { flex: 1; min-width: 0; min-height: 34px; padding: 0 8px; border: 1px solid var(--ms-line); border-radius: 8px; background: var(--ms-surface); color: var(--ms-text); font: inherit; font-size: 0.75rem; }
    @media (max-width: 700px) { .summary-row { grid-template-columns: 1fr; } .review-list { grid-template-columns: 1fr; } .hide-bar { flex-wrap: wrap; } }
  `],
})
export class AdminStoreReviewsComponent implements OnInit {
  private readonly api = inject(AdminStoreService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly reviews = signal<AdminStoreReview[]>([]);
  protected readonly filter = signal<ReviewFilter>('all');
  protected readonly target = signal<AdminStoreReview | null>(null);
  protected readonly reason = signal('');
  protected readonly busyId = signal<string | null>(null);

  protected readonly filters: ReadonlyArray<{ value: ReviewFilter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'approved', label: 'Approved' },
    { value: 'hidden', label: 'Hidden' },
  ];

  protected readonly visibleReviews = computed(() => {
    const filter = this.filter();
    return filter === 'all' ? this.reviews() : this.reviews().filter((row) => row.status === filter);
  });
  protected readonly approvedCount = computed(() => this.reviews().filter((row) => row.status === 'approved').length);
  protected readonly hiddenCount = computed(() => this.reviews().filter((row) => row.status === 'hidden').length);
  protected readonly averageRating = computed(() => {
    const rows = this.reviews().filter((row) => row.status === 'approved');
    if (rows.length === 0) return 0;
    return rows.reduce((sum, row) => sum + row.rating, 0) / rows.length;
  });

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.reviews().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (response) => this.reviews.set(response.data ?? []),
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected setFilter(value: ReviewFilter): void {
    this.filter.set(value);
    this.cancel();
  }

  protected countFor(value: ReviewFilter): number {
    if (value === 'approved') return this.approvedCount();
    if (value === 'hidden') return this.hiddenCount();
    return this.reviews().length;
  }

  protected askHide(review: AdminStoreReview): void {
    this.target.set(review);
    this.reason.set('');
  }

  protected cancel(): void {
    this.target.set(null);
    this.reason.set('');
  }

  protected hide(review: AdminStoreReview): void {
    if (this.reason().trim().length < 3 || this.busyId()) return;
    this.busyId.set(review.id);
    this.api.moderateReview(review.id, 'hidden', this.reason().trim()).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busyId.set(null)),
    ).subscribe({
      next: (response) => {
        this.replace(response.data);
        this.cancel();
        this.ui.success('Review hidden');
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected approve(review: AdminStoreReview): void {
    if (this.busyId()) return;
    this.busyId.set(review.id);
    this.api.moderateReview(review.id, 'approved').pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busyId.set(null)),
    ).subscribe({
      next: (response) => {
        this.replace(response.data);
        this.ui.success('Review restored');
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  private replace(review: AdminStoreReview): void {
    this.reviews.update((rows) => rows.map((row) => (row.id === review.id ? review : row)));
  }
}
