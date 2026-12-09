import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { EmptyStateComponent } from '@marketspase/shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '@marketspase/shared/ui/error-state/error-state.component';
import { PageHeaderComponent } from '@marketspase/shared/ui/page-header/page-header.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ApiError, userError } from '../../../core/http/api-error';
import {
  TUTORIAL_AREAS,
  Tutorial,
  TutorialArea,
  TutorialService,
  tutorialAreaBlurb,
  tutorialAreaIcon,
} from '../../../core/tutorials/tutorial.service';

type AreaFilter = 'All' | TutorialArea;
type StatusFilter = 'all' | 'live' | 'hidden';
type SortMode = 'area' | 'newest' | 'views' | 'title';

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

const extractId = (input: string): string | null => {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  if (YOUTUBE_ID.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (url.pathname === '/watch') {
        const id = url.searchParams.get('v') ?? '';
        return YOUTUBE_ID.test(id) ? id : null;
      }
      for (const prefix of ['/embed/', '/shorts/', '/live/', '/v/']) {
        if (url.pathname.startsWith(prefix)) {
          const id = url.pathname.slice(prefix.length).split('/')[0] ?? '';
          if (YOUTUBE_ID.test(id)) return id;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
};

const areaIndex = new Map(TUTORIAL_AREAS.map((area, index) => [area, index]));
const timeOf = (value?: string | null): number => {
  const ms = value ? new Date(value).getTime() : 0;
  return Number.isFinite(ms) ? ms : 0;
};

/**
 * @title Platform tutorials - tutorial library admin desk.
 *
 * Mirrors the partner library: the same eleven areas, area counts, search,
 * status and sort. Paste a YouTube link, preview it, pick the area and save.
 * Duplicate links are blocked before they reach the server.
 */
@Component({
  selector: 'async-admin-tutorials',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    ErrorStateComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
    PageHeaderComponent,
    PageSkeletonComponent,
    ReactiveFormsModule,
  ],
  template: `
    <section class="tutorials-page">
      <async-page-header
        eyebrow="Content · Tutorials"
        title="Tutorial library"
        subtitle="Publish short how-to videos by app area. Paste a YouTube link, choose where it belongs, and members see it immediately."
      >
        <button mat-stroked-button type="button" (click)="reload()" [disabled]="loading()">
          <mat-icon aria-hidden="true">refresh</mat-icon>
          Refresh
        </button>
        <button mat-flat-button color="primary" type="button" (click)="openCreate()">
          <mat-icon aria-hidden="true">add</mat-icon>
          New tutorial
        </button>
      </async-page-header>

      @if (notice(); as note) {
        <p class="notice" role="status">{{ note }}</p>
      }

      @if (loading()) {
        <async-page-skeleton layout="table" [rows]="5" label="tutorials" [showHeader]="false" />
      } @else if (error(); as err) {
        <async-error-state [message]="err" context="the tutorial library">
          <button mat-stroked-button type="button" (click)="reload()">Try again</button>
        </async-error-state>
      } @else {
        <section class="summary-strip" aria-label="Tutorial summary">
          <div><span>Videos</span><strong>{{ rows().length }}</strong></div>
          <div><span>Live</span><strong>{{ liveCount() }}</strong></div>
          <div><span>Hidden</span><strong>{{ hiddenCount() }}</strong></div>
          <div><span>Areas covered</span><strong>{{ areasWithVideos() }}/{{ areasList.length }}</strong></div>
        </section>

        <section class="area-browser" aria-labelledby="area-browser-title">
          <div class="section-head">
            <div>
              <p class="eyebrow">Browse by area</p>
              <h2 id="area-browser-title">The same shelves members see</h2>
            </div>
            <span class="section-count">{{ areasWithVideos() }} with videos</span>
          </div>

          <div class="area-grid" role="group" aria-label="Filter tutorials by app area">
            <button
              type="button"
              class="area-card"
              [class.is-active]="areaFilter() === 'All'"
              [attr.aria-pressed]="areaFilter() === 'All'"
              (click)="setArea('All')">
              <span class="area-icon" aria-hidden="true"><mat-icon>apps</mat-icon></span>
              <span class="area-copy"><strong>All tutorials</strong><small>Full library</small></span>
              <span class="area-count">{{ rows().length }}</span>
            </button>
            @for (area of areas(); track area.area) {
              <button
                type="button"
                class="area-card"
                [class.is-active]="areaFilter() === area.area"
                [class.is-empty]="area.count === 0"
                [attr.aria-pressed]="areaFilter() === area.area"
                (click)="setArea(area.area)">
                <span class="area-icon" aria-hidden="true"><mat-icon>{{ areaIcon(area.area) }}</mat-icon></span>
                <span class="area-copy"><strong>{{ area.area }}</strong><small>{{ areaBlurb(area.area) }}</small></span>
                <span class="area-count">{{ area.count }}</span>
              </button>
            }
          </div>
        </section>

        @if (showForm()) {
          <form id="tutorial-form" class="dp-card tutorial-form" [formGroup]="form" (ngSubmit)="save()">
            <div class="form-head">
              <div>
                <p class="eyebrow">{{ editingId() ? 'Edit tutorial' : 'New tutorial' }}</p>
                <h2>{{ editingId() ? 'Update the video details' : 'Add a YouTube tutorial' }}</h2>
                <p class="muted">Paste the link, choose the area and save. The server verifies the video before it goes live.</p>
              </div>
              <button mat-button type="button" (click)="cancelEdit()" [disabled]="saving()">Cancel</button>
            </div>

            <div class="form-grid">
              <aside class="preview-panel" aria-label="Video preview">
                @if (previewId(); as id) {
                  <img [src]="thumb(id)" alt="YouTube video preview" />
                  <strong>{{ previewTitle() }}</strong>
                  <span class="preview-meta">{{ form.controls.area.value }} · {{ form.controls.order.value ?? 'Auto order' }}</span>
                  @if (duplicate(); as dup) {
                    <span class="preview-warning">Already in {{ dup.area }} · order {{ dup.order }}</span>
                  }
                } @else {
                  <div class="preview-empty">
                    <mat-icon aria-hidden="true">smart_display</mat-icon>
                    <span>Paste a YouTube link to preview the video before saving.</span>
                  </div>
                }
              </aside>

              <div class="fields">
                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>YouTube link</mat-label>
                  <input #urlInput matInput formControlName="url" placeholder="https://www.youtube.com/watch?v=..." />
                  <mat-hint>Watch, youtu.be, shorts or embed links are accepted.</mat-hint>
                  @if (form.get('url')?.hasError('required') && form.get('url')?.touched) {
                    <mat-error>A YouTube link is required</mat-error>
                  }
                </mat-form-field>

                <div class="title-row span-2">
                  <mat-form-field appearance="outline">
                    <mat-label>Title</mat-label>
                    <input matInput formControlName="title" maxlength="120" placeholder="e.g. How to claim your bonus" />
                    @if (form.get('title')?.hasError('required') && form.get('title')?.touched) {
                      <mat-error>Give the video a title</mat-error>
                    }
                  </mat-form-field>
                  <button
                    mat-stroked-button
                    type="button"
                    class="fetch-title"
                    (click)="fetchTitle()"
                    [disabled]="!previewId() || fetchingTitle()">
                    <mat-icon aria-hidden="true">title</mat-icon>
                    {{ fetchingTitle() ? 'Fetching…' : 'Use video title' }}
                  </button>
                </div>

                <mat-form-field appearance="outline">
                  <mat-label>App area</mat-label>
                  <mat-select formControlName="area">
                    @for (area of areasList; track area) {
                      <mat-option [value]="area">
                        <span class="option-row"><mat-icon aria-hidden="true">{{ areaIcon(area) }}</mat-icon>{{ area }}</span>
                      </mat-option>
                    }
                  </mat-select>
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Order in area</mat-label>
                  <input matInput type="number" formControlName="order" min="0" max="10000" step="1" inputmode="numeric" placeholder="Auto" />
                  <mat-hint>Lower numbers first. Leave blank to append.</mat-hint>
                  @if (form.get('order')?.hasError('min') || form.get('order')?.hasError('max') || form.get('order')?.hasError('pattern')) {
                    <mat-error>Use a whole number from 0 to 10000.</mat-error>
                  }
                </mat-form-field>

                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>Description (optional)</mat-label>
                  <input matInput formControlName="description" maxlength="500" placeholder="What the member will learn" />
                </mat-form-field>

                <div class="form-actions span-2">
                  <button mat-flat-button color="primary" type="submit" [disabled]="form.invalid || saving() || !!duplicate()">
                    {{ saving() ? 'Verifying…' : editingId() ? 'Save changes' : 'Add tutorial' }}
                  </button>
                  @if (editingId()) {
                    <button mat-button type="button" (click)="cancelEdit()" [disabled]="saving()">Cancel</button>
                  }
                  @if (formError(); as err) {
                    <span class="error" role="alert">{{ err }}</span>
                  }
                </div>
              </div>
            </div>
          </form>
        }

        <section class="library" aria-labelledby="library-title">
          <div class="library-head">
            <div>
              <p class="eyebrow">Library</p>
              <h2 id="library-title">{{ areaFilter() === 'All' ? 'All tutorials' : areaFilter() + ' tutorials' }}</h2>
              <p class="muted">{{ filtered().length }} of {{ rows().length }} videos shown</p>
            </div>
            <div class="toolbar">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Search</mat-label>
                <input matInput [value]="query()" (input)="setQuery($event)" placeholder="Title, description or area" />
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Status</mat-label>
                <mat-select [value]="statusFilter()" (selectionChange)="statusFilter.set($event.value)">
                  <mat-option value="all">All</mat-option>
                  <mat-option value="live">Live only</mat-option>
                  <mat-option value="hidden">Hidden only</mat-option>
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Sort</mat-label>
                <mat-select [value]="sortMode()" (selectionChange)="sortMode.set($event.value)">
                  <mat-option value="area">Area order</mat-option>
                  <mat-option value="newest">Newest</mat-option>
                  <mat-option value="views">Most viewed</mat-option>
                  <mat-option value="title">Title A-Z</mat-option>
                </mat-select>
              </mat-form-field>
              <button mat-button type="button" (click)="resetFilters()">Reset</button>
            </div>
          </div>

          @if (filtered().length > 0) {
            <div class="table-wrap">
              <table mat-table [dataSource]="filtered()" class="mat-elevation-z2">
                <ng-container matColumnDef="video">
                  <th mat-header-cell *matHeaderCellDef>Video</th>
                  <td mat-cell *matCellDef="let row" class="video-cell">
                    <a class="thumb-link" [href]="youtubeUrl(row.youtubeId)" target="_blank" rel="noopener" [attr.aria-label]="'Open ' + row.title + ' on YouTube'">
                      <img [src]="thumb(row.youtubeId)" [alt]="row.title" loading="lazy" />
                      <mat-icon aria-hidden="true">play_circle</mat-icon>
                    </a>
                    <span class="video-copy">
                      <strong>{{ row.title }}</strong>
                      <span>{{ row.description || 'No description yet' }}</span>
                    </span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="area">
                  <th mat-header-cell *matHeaderCellDef>Area</th>
                  <td mat-cell *matCellDef="let row">
                    <span class="area-pill"><mat-icon aria-hidden="true">{{ areaIcon(row.area) }}</mat-icon>{{ row.area }}</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="order">
                  <th mat-header-cell *matHeaderCellDef>Order</th>
                  <td mat-cell *matCellDef="let row"><span class="order-pill">{{ row.order }}</span></td>
                </ng-container>

                <ng-container matColumnDef="views">
                  <th mat-header-cell *matHeaderCellDef>Views</th>
                  <td mat-cell *matCellDef="let row">{{ row.viewCount || 0 }}</td>
                </ng-container>

                <ng-container matColumnDef="status">
                  <th mat-header-cell *matHeaderCellDef>Status</th>
                  <td mat-cell *matCellDef="let row">
                    <span class="dp-status {{ row.active ? 'dp-status--ok' : 'dp-status--neutral' }}">{{ row.active ? 'Live' : 'Hidden' }}</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="actions">
                  <th mat-header-cell *matHeaderCellDef>Actions</th>
                  <td mat-cell *matCellDef="let row" class="actions-cell">
                    <button mat-button type="button" (click)="startEdit(row)" [disabled]="actingId() === row.id">Edit</button>
                    <button mat-button type="button" (click)="toggle(row)" [disabled]="actingId() === row.id">
                      {{ row.active ? 'Hide' : 'Show' }}
                    </button>
                    @if (confirmId() === row.id) {
                      <button mat-button color="warn" type="button" (click)="remove(row)" [disabled]="actingId() === row.id">Confirm delete</button>
                      <button mat-button type="button" (click)="confirmId.set(null)">Keep</button>
                    } @else {
                      <button mat-button color="warn" type="button" (click)="confirmId.set(row.id)">Delete</button>
                    }
                  </td>
                </ng-container>

                <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
                <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>
              </table>
            </div>
          } @else {
            <async-empty-state
              icon="video_library"
              [title]="rows().length === 0 ? 'No tutorials yet' : 'No tutorials match this view'"
              [message]="rows().length === 0 ? 'Paste your first YouTube link to start the member library.' : 'Try another search, status or area.'"
              [next]="rows().length === 0 ? 'Add a video, choose its area and save.' : 'Clear the filters or add a video to this area.'"
            >
              @if (rows().length === 0) {
                <button mat-flat-button color="primary" type="button" (click)="openCreate()">Add first tutorial</button>
              } @else {
                <button mat-flat-button color="primary" type="button" (click)="openCreate(currentArea())">Add video here</button>
                <button mat-stroked-button type="button" (click)="resetFilters()">Clear filters</button>
              }
            </async-empty-state>
          }
        </section>
      }
    </section>
  `,
  styles: [`
    .tutorials-page { display: flex; flex-direction: column; gap: 1.25em; padding-bottom: 2em; }
    .notice { color: var(--ms-success); margin: 0; }
    .summary-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 0.75em;
    }
    .summary-strip div {
      padding: 0.9em 1em;
      border: 1px solid var(--ms-line);
      border-radius: 10px;
      background: var(--ms-surface);
      display: flex;
      flex-direction: column;
      gap: 0.2em;
    }
    .summary-strip span { color: var(--ms-text-muted); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.06em; }
    .summary-strip strong { font-size: 1.35rem; line-height: 1.1; }

    .area-browser, .library {
      border: 1px solid var(--ms-line);
      border-radius: 12px;
      background: var(--ms-surface);
      padding: 1.1em;
    }
    .section-head, .library-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1em;
      flex-wrap: wrap;
      margin-bottom: 0.9em;
    }
    .section-head h2, .library-head h2 { margin: 0; font-size: 1.1rem; }
    .section-head .eyebrow, .library-head .eyebrow { margin: 0 0 0.2em; }
    .section-count { color: var(--ms-text-muted); font-size: 0.82rem; }

    .area-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.65em; }
    .area-card {
      display: flex;
      align-items: center;
      gap: 0.65em;
      width: 100%;
      padding: 0.7em;
      font: inherit;
      border: 1px solid var(--ms-line);
      border-radius: 10px;
      background: var(--ms-surface);
      color: var(--ms-text);
      text-align: left;
      cursor: pointer;
      transition: border-color 120ms ease, background 120ms ease, transform 120ms ease;
    }
    .area-card:hover { border-color: var(--ms-primary); transform: translateY(-1px); }
    .area-card.is-active { border-color: var(--ms-primary); background: var(--ms-primary-soft); }
    .area-card.is-empty { opacity: 0.68; }
    .area-icon {
      width: 34px;
      height: 34px;
      flex: none;
      border-radius: 9px;
      display: inline-grid;
      place-items: center;
      background: var(--ms-surface-3);
      color: var(--ms-primary);
    }
    .area-icon mat-icon { font-size: 19px; height: 19px; width: 19px; }
    .area-copy { min-width: 0; display: flex; flex-direction: column; gap: 0.1em; }
    .area-copy strong { font-size: 0.86rem; }
    .area-copy small { color: var(--ms-text-muted); font-size: 0.71rem; line-height: 1.25; }
    .area-count {
      margin-left: auto;
      min-width: 1.8em;
      padding: 0.1em 0.45em;
      border-radius: 999px;
      background: var(--ms-surface-3);
      color: var(--ms-text-muted);
      font-size: 0.74rem;
      font-weight: 700;
      text-align: center;
    }
    .area-card.is-active .area-count { background: var(--ms-primary); color: #fff; }

    .tutorial-form { padding: 1.1em; scroll-margin-top: 80px; }
    .form-head { display: flex; justify-content: space-between; gap: 1em; align-items: flex-start; margin-bottom: 0.9em; }
    .form-head h2 { margin: 0; font-size: 1.05rem; }
    .form-head .eyebrow { margin: 0 0 0.2em; }
    .form-head .muted { margin: 0.25em 0 0; }
    .form-grid { display: grid; grid-template-columns: minmax(220px, 300px) minmax(0, 1fr); gap: 1em; align-items: start; }
    .preview-panel {
      display: flex;
      flex-direction: column;
      gap: 0.55em;
      padding: 0.8em;
      border: 1px solid var(--ms-line);
      border-radius: 10px;
      background: var(--ms-surface-2);
    }
    .preview-panel img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 8px; background: var(--ms-surface-3); }
    .preview-panel strong { font-size: 0.9rem; line-height: 1.3; }
    .preview-meta { color: var(--ms-text-muted); font-size: 0.76rem; }
    .preview-warning { color: var(--ms-error); font-size: 0.76rem; font-weight: 650; }
    .preview-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.5em;
      min-height: 160px;
      padding: 1em;
      border: 1px dashed var(--ms-line);
      border-radius: 8px;
      color: var(--ms-text-muted);
      text-align: center;
      font-size: 0.82rem;
    }
    .preview-empty mat-icon { font-size: 34px; height: 34px; width: 34px; }
    .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.7em; }
    .span-2 { grid-column: 1 / -1; }
    .title-row { display: flex; align-items: flex-start; gap: 0.6em; }
    .title-row mat-form-field { flex: 1; min-width: 0; }
    .fetch-title { min-height: 44px; margin-top: 0.2em; white-space: nowrap; }
    .option-row { display: inline-flex; align-items: center; gap: 0.45em; }
    .option-row mat-icon { font-size: 17px; height: 17px; width: 17px; }
    .form-actions { display: flex; align-items: center; gap: 0.75em; flex-wrap: wrap; }
    .form-actions button { min-height: 44px; }
    .error { color: var(--ms-error); }
    .muted { color: var(--ms-text-muted); }

    .toolbar { display: flex; align-items: center; gap: 0.6em; flex-wrap: wrap; }
    .toolbar mat-form-field { width: 180px; }
    .table-wrap { overflow-x: auto; border-radius: 8px; }
    table { width: 100%; }
    .video-cell { display: flex; gap: 0.75em; align-items: center; min-width: 280px; }
    .thumb-link { position: relative; display: inline-flex; flex: none; }
    .thumb-link img { width: 112px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 8px; display: block; }
    .thumb-link mat-icon {
      position: absolute;
      inset: 50% auto auto 50%;
      transform: translate(-50%, -50%);
      color: #fff;
      filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.6));
      pointer-events: none;
    }
    .video-copy { display: flex; flex-direction: column; gap: 0.15em; min-width: 0; }
    .video-copy strong { font-size: 0.9rem; }
    .video-copy span { color: var(--ms-text-muted); font-size: 0.8rem; }
    .area-pill { display: inline-flex; align-items: center; gap: 0.3em; padding: 0.2em 0.55em; border-radius: 999px; background: var(--ms-surface-3); font-size: 0.78rem; white-space: nowrap; }
    .area-pill mat-icon { font-size: 15px; height: 15px; width: 15px; }
    .order-pill { display: inline-block; min-width: 2em; padding: 0.15em 0.45em; border-radius: 6px; background: var(--ms-surface-3); text-align: center; font-variant-numeric: tabular-nums; }
    .actions-cell { white-space: nowrap; }

    @media (max-width: 900px) {
      .form-grid { grid-template-columns: 1fr; }
      .preview-panel { order: 2; }
      .fields { order: 1; }
      .title-row { flex-direction: column; }
      .fetch-title { align-self: flex-start; }
    }
    @media (max-width: 640px) {
      .fields { grid-template-columns: 1fr; }
      .span-2 { grid-column: auto; }
      .toolbar mat-form-field { width: 100%; }
      .area-grid { grid-template-columns: 1fr 1fr; }
    }
  `],
})
export class AdminTutorialsComponent implements OnInit {
  private readonly tutorials = inject(TutorialService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly urlInput = viewChild<ElementRef<HTMLInputElement>>('urlInput');

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly fetchingTitle = signal(false);
  protected readonly actingId = signal<string | null>(null);
  protected readonly confirmId = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly showForm = signal(false);
  protected readonly rows = signal<Tutorial[]>([]);
  protected readonly previewId = signal<string | null>(null);
  protected readonly areaFilter = signal<AreaFilter>('All');
  protected readonly statusFilter = signal<StatusFilter>('all');
  protected readonly query = signal('');
  protected readonly sortMode = signal<SortMode>('area');

  protected readonly areasList = TUTORIAL_AREAS;
  protected readonly displayedColumns = ['video', 'area', 'order', 'views', 'status', 'actions'];

  protected readonly form = this.fb.group({
    url: this.fb.nonNullable.control('', [Validators.required, Validators.minLength(5)]),
    title: this.fb.nonNullable.control('', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]),
    description: this.fb.nonNullable.control('', Validators.maxLength(500)),
    area: this.fb.nonNullable.control<TutorialArea>('Start', Validators.required),
    order: this.fb.control<number | null>(null, [
      Validators.min(0),
      Validators.max(10000),
      Validators.pattern(/^\d+$/),
    ]),
  });

  protected readonly liveCount = computed(() => this.rows().filter((row) => row.active).length);
  protected readonly hiddenCount = computed(() => this.rows().filter((row) => !row.active).length);

  protected readonly areas = computed(() => TUTORIAL_AREAS.map((area) => {
    const items = this.rows().filter((row) => (row.area ?? 'Start') === area);
    return { area, count: items.length, live: items.filter((item) => item.active).length };
  }));

  protected readonly areasWithVideos = computed(() => this.areas().filter((area) => area.count > 0).length);

  protected readonly filtered = computed(() => {
    const needle = this.query().trim().toLowerCase();
    const area = this.areaFilter();
    const status = this.statusFilter();
    const list = this.rows().filter((row) => {
      if (area !== 'All' && (row.area ?? 'Start') !== area) return false;
      if (status === 'live' && !row.active) return false;
      if (status === 'hidden' && row.active) return false;
      if (!needle) return true;
      return `${row.title} ${row.description} ${row.area}`.toLowerCase().includes(needle);
    });

    return [...list].sort((a, b) => {
      switch (this.sortMode()) {
        case 'newest':
          return timeOf(b.createdAt) - timeOf(a.createdAt)
            || (areaIndex.get(a.area) ?? 99) - (areaIndex.get(b.area) ?? 99)
            || a.order - b.order;
        case 'views':
          return (b.viewCount || 0) - (a.viewCount || 0)
            || (areaIndex.get(a.area) ?? 99) - (areaIndex.get(b.area) ?? 99)
            || a.order - b.order;
        case 'title':
          return a.title.localeCompare(b.title);
        default:
          return (areaIndex.get(a.area) ?? 99) - (areaIndex.get(b.area) ?? 99)
            || a.order - b.order
            || a.title.localeCompare(b.title);
      }
    });
  });

  protected readonly duplicate = computed(() => {
    const id = this.previewId();
    if (!id) return null;
    const editing = this.editingId();
    return this.rows().find((row) => row.youtubeId === id && row.id !== editing) ?? null;
  });

  ngOnInit(): void {
    this.form.controls.url.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.previewId.set(extractId(value));
        this.formError.set(null);
      });
    this.reload();
  }

  protected thumb(id: string): string {
    return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
  }

  protected youtubeUrl(id: string): string {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  }

  protected areaIcon(area: TutorialArea): string {
    return tutorialAreaIcon(area);
  }

  protected areaBlurb(area: TutorialArea): string {
    return tutorialAreaBlurb(area);
  }

  protected previewTitle(): string {
    return this.form.controls.title.value.trim() || 'Video preview';
  }

  protected currentArea(): TutorialArea {
    const area = this.areaFilter();
    return area === 'All' ? 'Start' : area;
  }

  protected setArea(area: AreaFilter): void {
    this.areaFilter.set(area);
    if (this.showForm() && !this.editingId() && area !== 'All') {
      this.form.controls.area.setValue(area);
    }
  }

  protected setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected resetFilters(): void {
    this.areaFilter.set('All');
    this.statusFilter.set('all');
    this.query.set('');
  }

  protected reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.confirmId.set(null);
    this.tutorials
      .adminList()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.rows.set(res.data?.items ?? []);
          this.loading.set(false);
        },
        error: (err: ApiError) => {
          this.error.set(userError(err));
          this.loading.set(false);
        },
      });
  }

  protected openCreate(preferredArea?: TutorialArea): void {
    const area = preferredArea ?? this.currentArea();
    this.editingId.set(null);
    this.formError.set(null);
    this.notice.set(null);
    this.previewId.set(null);
    this.form.reset({ url: '', title: '', description: '', area, order: null });
    this.form.controls.url.setValidators([Validators.required, Validators.minLength(5)]);
    this.form.controls.url.updateValueAndValidity();
    this.showForm.set(true);
    this.revealForm();
  }

  private revealForm(): void {
    setTimeout(() => {
      if (typeof document === 'undefined') return;
      document.getElementById('tutorial-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      this.urlInput()?.nativeElement.focus({ preventScroll: true });
    }, 0);
  }

  protected startEdit(row: Tutorial): void {
    this.editingId.set(row.id);
    this.formError.set(null);
    this.notice.set(null);
    this.previewId.set(row.youtubeId);
    this.form.reset({
      url: '',
      title: row.title,
      description: row.description ?? '',
      area: row.area,
      order: row.order ?? null,
    });
    // Editing keeps the current video unless a new link is pasted.
    this.form.controls.url.clearValidators();
    this.form.controls.url.updateValueAndValidity();
    this.showForm.set(true);
    this.revealForm();
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
    this.previewId.set(null);
    this.formError.set(null);
    this.form.reset({ url: '', title: '', description: '', area: this.currentArea(), order: null });
    this.form.controls.url.setValidators([Validators.required, Validators.minLength(5)]);
    this.form.controls.url.updateValueAndValidity();
    this.showForm.set(false);
  }

  protected async fetchTitle(): Promise<void> {
    const id = this.previewId();
    if (!id || this.fetchingTitle()) return;
    this.fetchingTitle.set(true);
    this.formError.set(null);
    try {
      const response = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(this.youtubeUrl(id))}&format=json`,
      );
      if (!response.ok) throw new Error('YouTube did not return video details.');
      const data = await response.json() as { title?: string };
      const title = String(data?.title ?? '').trim();
      if (!title) throw new Error('YouTube did not return a title.');
      this.form.controls.title.setValue(title.slice(0, 120));
      this.form.controls.title.markAsDirty();
    } catch {
      this.formError.set('Could not fetch the title. Type it manually and save.');
    } finally {
      this.fetchingTitle.set(false);
    }
  }

  protected save(): void {
    if (this.form.invalid || this.saving()) return;
    const duplicate = this.duplicate();
    if (duplicate) {
      this.formError.set(`This video is already in ${duplicate.area} at order ${duplicate.order}. Edit that row instead.`);
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    this.notice.set(null);

    const v = this.form.getRawValue();
    const editing = this.editingId();
    const parsedOrder = v.order === null || v.order === undefined ? null : Number(v.order);
    const order = parsedOrder === null || !Number.isFinite(parsedOrder)
      ? null
      : Math.max(0, Math.min(10000, Math.round(parsedOrder)));
    const orderPayload = order === null ? {} : { order };
    const request = editing
      ? this.tutorials.update(editing, {
          ...(v.url.trim() ? { url: v.url.trim() } : {}),
          title: v.title.trim(),
          description: v.description.trim(),
          area: v.area,
          ...orderPayload,
        })
      : this.tutorials.create({
          url: v.url.trim(),
          title: v.title.trim(),
          description: v.description.trim(),
          area: v.area,
          ...orderPayload,
        });

    const savedArea = v.area;
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.showForm.set(false);
        this.editingId.set(null);
        this.previewId.set(null);
        this.form.reset({ url: '', title: '', description: '', area: savedArea, order: null });
        this.form.controls.url.setValidators([Validators.required, Validators.minLength(5)]);
        this.form.controls.url.updateValueAndValidity();
        this.areaFilter.set(savedArea);
        this.statusFilter.set('all');
        this.query.set('');
        this.notice.set(editing ? 'Tutorial updated - members see it now.' : 'Tutorial added - members see it now.');
        this.reload();
      },
      error: (err: ApiError) => {
        this.saving.set(false);
        this.formError.set(userError(err));
      },
    });
  }

  protected toggle(row: Tutorial): void {
    if (this.actingId()) return;
    this.actingId.set(row.id);
    this.notice.set(null);
    this.error.set(null);
    this.tutorials
      .update(row.id, { active: !row.active })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.notice.set(row.active ? 'Tutorial hidden from members.' : 'Tutorial live for members.');
          this.reload();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }

  protected remove(row: Tutorial): void {
    if (this.actingId()) return;
    this.actingId.set(row.id);
    this.tutorials
      .remove(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actingId.set(null);
          this.confirmId.set(null);
          this.notice.set('Tutorial deleted.');
          this.reload();
        },
        error: (err: ApiError) => {
          this.actingId.set(null);
          this.error.set(userError(err));
        },
      });
  }
}
