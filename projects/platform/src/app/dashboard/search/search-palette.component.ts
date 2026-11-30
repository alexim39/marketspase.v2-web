import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterModule } from '@angular/router';
import { catchError, debounceTime, EMPTY, map, of, Subject, switchMap } from 'rxjs';
import { SearchHit, SearchResults, SearchService } from '../../core/search/search.service';
import { ThemeTogglerService } from '../../_common/services/theme-toggler.service';
import { AuthService } from '../../core/auth/auth.service';
import { ApiError } from '../../core/http/api-error';

interface PaletteRow {
  section: string;
  icon: string;
  label: string;
  sub: string;
  link?: string;
  run?: () => void;
}

interface IndexedRow extends PaletteRow {
  index: number;
}

interface PaletteSection {
  name: string;
  icon: string;
  more?: string;
  rows: IndexedRow[];
}

type SearchScope = 'all' | 'people' | 'learning' | 'community';

const SECTION_META: Record<string, { icon: string; more?: string }> = {
  Commands: { icon: 'bolt' },
  Suggested: { icon: 'bolt' },
  Recent: { icon: 'history' },
  Members: { icon: 'group', more: '/dashboard/mentorship/partners/my-partners' },
  Prospects: { icon: 'person_search', more: '/dashboard/prospects/pipeline' },
  Courses: { icon: 'school', more: '/dashboard/training/courses' },
  Posts: { icon: 'forum', more: '/dashboard/community' },
};

const RECENTS_KEY = 'dp-search-recents';
const RECENT_LIMIT = 5;

function readRecents(): PaletteRow[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]') as Array<Partial<PaletteRow>>;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r) => typeof r?.link === 'string' && typeof r?.label === 'string')
      .slice(0, RECENT_LIMIT)
      .map((r) => ({ section: 'Recent', icon: r.icon ?? 'history', label: String(r.label), sub: String(r.sub ?? ''), link: String(r.link) }));
  } catch {
    return [];
  }
}

function pushRecent(row: PaletteRow): void {
  if (!row.link) return;
  try {
    const rest = readRecents().filter((r) => r.link !== row.link);
    localStorage.setItem(RECENTS_KEY, JSON.stringify(
      [{ section: 'Recent', icon: row.icon, label: row.label, sub: row.sub, link: row.link }, ...rest].slice(0, RECENT_LIMIT),
    ));
  } catch { /* private mode — recents simply don't persist */ }
}

/**
 * @title Search palette — command centre (⌘K across actions + everything).
 *
 * Desktop: a focused command-palette surface with scope chips, grouped
 * results, recents, command mode and keyboard-first navigation.
 * Mobile: the same engine inside a native full-width search sheet with a
 * grabber, Cancel action, touch-sized rows and safe-area padding.
 */
@Component({
  selector: 'async-search-palette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatDialogModule,
    MatIconModule,
    MatProgressBarModule,
    RouterModule,
  ],
  template: `
    <div class="palette">
      <span class="palette-grabber" aria-hidden="true"></span>

      <header class="palette-head">
        <div class="palette-search-row">
          <div class="palette-search">
            <span class="palette-search-icon" aria-hidden="true"><mat-icon>search</mat-icon></span>
            <input
              #box
              class="palette-input"
              type="text"
              inputmode="search"
              [(ngModel)]="query"
              (ngModelChange)="push($event)"
              (keydown)="onKey($event)"
              placeholder="Search your workspace…"
              aria-label="Search MarketSpase"
              role="combobox"
              aria-autocomplete="list"
              [attr.aria-expanded]="sections().length > 0"
              [attr.aria-controls]="sections().length ? 'palette-results' : null"
              [attr.aria-activedescendant]="activeOptionId()"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
            />
            @if (query()) {
              <button class="palette-clear" type="button" (click)="push('')" aria-label="Clear search">
                <mat-icon aria-hidden="true">close</mat-icon>
              </button>
            }
            <kbd class="palette-esc">esc</kbd>
          </div>
          <button class="palette-cancel" type="button" (click)="close()">Cancel</button>
        </div>

        @if (showScopes()) {
          <div class="palette-scopes" role="group" aria-label="Search scope">
            @for (item of scopes; track item.key) {
              <button
                type="button"
                class="scope-chip"
                [class.is-active]="scope() === item.key"
                [attr.aria-pressed]="scope() === item.key"
                (click)="setScope(item.key)"
              >
                <mat-icon aria-hidden="true">{{ item.icon }}</mat-icon>
                <span class="scope-full">{{ item.label }}</span>
                <span class="scope-short">{{ item.short }}</span>
              </button>
            }
          </div>
        }
      </header>

      @if (searching()) {
        <mat-progress-bar class="palette-progress" mode="indeterminate" aria-label="Searching" />
      }

      @if (error(); as err) {
        <div class="palette-error" role="alert">
          <mat-icon aria-hidden="true">error_outline</mat-icon>
          <span>{{ err }}</span>
          <button type="button" (click)="retry()">Try again</button>
        </div>
      }

      <div class="palette-body" #resultsBox>
        @if (sections().length > 0) {
          <div id="palette-results" class="results" role="listbox" aria-label="Search results">
            @for (sec of sections(); track sec.name) {
              <section class="sec-block">
                <div class="sec-head">
                  <span class="sec-icon" aria-hidden="true"><mat-icon>{{ sec.icon }}</mat-icon></span>
                  <span class="sec-title">{{ sec.name }}</span>
                  <span class="sec-count">{{ sec.rows.length }}</span>
                  @if (sec.more) {
                    <a class="sec-more" [routerLink]="sec.more" (click)="close()">
                      View all <mat-icon aria-hidden="true">arrow_forward</mat-icon>
                    </a>
                  }
                </div>
                <div class="rows">
                  @for (row of sec.rows; track row.index) {
                    <div
                      role="option"
                      class="row"
                      [class.active]="row.index === active()"
                      [attr.aria-selected]="row.index === active()"
                      [attr.data-active]="row.index === active()"
                      [id]="optionId(row.index)"
                      (mouseenter)="setActive(row)"
                    >
                      @if (row.link) {
                        <a class="row-hit" [routerLink]="row.link" (click)="activate(row)">
                          <span [class]="'row-icon ' + toneFor(row.section)" aria-hidden="true"><mat-icon>{{ row.icon }}</mat-icon></span>
                          <span class="row-copy">
                            <strong [innerHTML]="highlightHtml(row.label)"></strong>
                            @if (row.sub) { <span class="muted">{{ row.sub }}</span> }
                          </span>
                          <mat-icon class="row-go" aria-hidden="true">arrow_forward</mat-icon>
                        </a>
                      } @else {
                        <button type="button" class="row-hit" (click)="activate(row)">
                          <span [class]="'row-icon ' + toneFor(row.section)" aria-hidden="true"><mat-icon>{{ row.icon }}</mat-icon></span>
                          <span class="row-copy">
                            <strong [innerHTML]="highlightHtml(row.label)"></strong>
                            @if (row.sub) { <span class="muted">{{ row.sub }}</span> }
                          </span>
                          <mat-icon class="row-go" aria-hidden="true">arrow_forward</mat-icon>
                        </button>
                      }
                    </div>
                  }
                </div>
              </section>
            }
          </div>
        } @else if (touched() && !searching() && !error()) {
          @if (shortQuery()) {
            <div class="palette-empty">
              <span class="palette-empty-icon" aria-hidden="true"><mat-icon>keyboard</mat-icon></span>
              <strong>Keep typing</strong>
              <p>Enter at least two characters to search people, prospects, courses and posts.</p>
            </div>
          } @else {
            <div class="palette-empty">
              <span class="palette-empty-icon" aria-hidden="true"><mat-icon>search_off</mat-icon></span>
              <strong>No matches found</strong>
              <p>Nothing matched “{{ query() }}” in {{ scopeLabel() }}. Try a name, stage, course or community post.</p>
              <div class="palette-empty-actions">
                <button type="button" class="empty-action is-primary" (click)="push('')">Clear search</button>
                <button type="button" class="empty-action" (click)="startCommand()">Try a command</button>
              </div>
            </div>
          }
        }
      </div>

      <footer class="palette-foot">
        <div class="hint-keys" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
        </div>
        <span class="palette-count" role="status" aria-live="polite">{{ flat().length }} result{{ flat().length === 1 ? '' : 's' }}</span>
      </footer>
    </div>
  `,
  styles: [`
    :host { display: block; }

    .palette {
      display: flex;
      width: min(760px, 94vw);
      max-height: min(78vh, 780px);
      flex-direction: column;
      overflow: hidden;
      border: 1px solid var(--ms-line);
      border-radius: 20px;
      background: var(--ms-surface);
      color: var(--ms-text);
    }

    .palette-grabber { display: none; }

    /* Header ------------------------------------------------------------ */
    .palette-head {
      display: flex;
      flex: none;
      flex-direction: column;
      gap: 0;
      padding: 14px 16px 12px;
      border-bottom: 1px solid var(--ms-line);
      background:
        radial-gradient(120% 150% at 100% 0%, var(--ms-primary-soft), transparent 58%),
        linear-gradient(180deg, var(--ms-surface-2), var(--ms-surface));
    }

    .palette-search-row { display: flex; align-items: center; gap: 8px; }
    .palette-search {
      display: flex;
      min-width: 0;
      flex: 1;
      min-height: 50px;
      align-items: center;
      gap: 9px;
      padding: 0 7px 0 9px;
      border: 1px solid var(--ms-line);
      border-radius: 14px;
      background: var(--ms-surface);
      box-shadow: var(--ms-shadow-sm);
      transition: border-color 160ms ease, box-shadow 160ms ease;
    }

    .palette-search:focus-within {
      border-color: var(--ms-primary);
      box-shadow: 0 0 0 4px var(--ms-primary-soft);
    }

    .palette-search-icon {
      display: grid;
      width: 30px;
      height: 30px;
      flex: none;
      place-items: center;
      border-radius: 9px;
      background: var(--ms-primary-soft);
      color: var(--ms-primary-strong);
    }

    .palette-search-icon mat-icon { width: 18px; height: 18px; margin: 0; font-size: 18px; }

    .palette-input {
      flex: 1;
      min-width: 0;
      height: 48px;
      padding: 0;
      border: 0;
      outline: 0;
      background: transparent;
      color: var(--ms-text);
      font: inherit;
      font-size: 1rem;
      font-weight: 500;
    }

    .palette-input::placeholder { color: var(--ms-text-muted); }

    .palette-clear {
      display: grid;
      width: 32px;
      height: 32px;
      flex: none;
      place-items: center;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: var(--ms-canvas);
      color: var(--ms-text-muted);
      cursor: pointer;
    }

    .palette-clear:hover { background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .palette-clear mat-icon { width: 17px; height: 17px; margin: 0; font-size: 17px; }

    kbd {
      display: inline-flex;
      min-width: 21px;
      min-height: 20px;
      align-items: center;
      justify-content: center;
      padding: 0 5px;
      border: 1px solid var(--ms-line);
      border-bottom-width: 2px;
      border-radius: 6px;
      background: var(--ms-canvas);
      color: var(--ms-text-muted);
      font: inherit;
      font-size: 0.6875rem;
      font-weight: 700;
      line-height: 1;
      white-space: nowrap;
    }

    .palette-esc { flex: none; margin-right: 2px; }
    .palette-cancel { display: none; }

    /* Scopes ------------------------------------------------------------ */
    .palette-scopes {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
      margin-top: 10px;
    }

    .scope-chip {
      display: inline-flex;
      min-height: 32px;
      align-items: center;
      gap: 5px;
      padding: 0 10px;
      border: 1px solid var(--ms-line);
      border-radius: 999px;
      background: var(--ms-surface);
      color: var(--ms-text-muted);
      font: inherit;
      font-size: 0.72rem;
      font-weight: 700;
      cursor: pointer;
      transition: border-color 140ms ease, background 140ms ease, color 140ms ease;
    }

    .scope-chip mat-icon { width: 15px; height: 15px; margin: 0; font-size: 15px; }
    .scope-short { display: none; }
    .scope-chip:hover { border-color: var(--ms-line-strong); color: var(--ms-text); }
    .scope-chip.is-active { border-color: var(--ms-primary); background: var(--ms-primary-soft); color: var(--ms-primary-strong); }

    .palette-progress { flex: none; height: 3px; }

    /* Results ----------------------------------------------------------- */
    .palette-body {
      flex: 1;
      min-height: 120px;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 8px 10px 10px;
      scrollbar-width: thin;
    }

    .results { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .sec-block { min-width: 0; }

    .sec-head {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      padding: 6px 8px 5px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--ms-surface) 88%, transparent);
      backdrop-filter: saturate(140%) blur(8px);
    }

    .sec-icon {
      display: grid;
      width: 22px;
      height: 22px;
      flex: none;
      place-items: center;
      border-radius: 7px;
      background: var(--ms-canvas);
      color: var(--ms-primary-strong);
    }

    .sec-icon mat-icon { width: 14px; height: 14px; margin: 0; font-size: 14px; }
    .sec-title { color: var(--ms-text); font-size: 0.68rem; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
    .sec-count { display: inline-grid; min-width: 18px; height: 18px; padding: 0 5px; place-items: center; border-radius: 999px; background: var(--ms-canvas); color: var(--ms-text-muted); font-size: 0.625rem; font-weight: 800; }
    .sec-more { display: inline-flex; min-height: 30px; align-items: center; gap: 2px; margin-left: auto; padding: 0 4px; border-radius: 7px; color: var(--ms-text-muted); font-size: 0.68rem; font-weight: 700; text-decoration: none; }
    .sec-more:hover { color: var(--ms-primary-strong); }
    .sec-more mat-icon { width: 14px; height: 14px; margin: 0; font-size: 14px; }

    .rows { display: flex; flex-direction: column; gap: 1px; }

    .row { min-width: 0; border-radius: 11px; }

    .row-hit {
      display: flex;
      width: 100%;
      min-height: 60px;
      align-items: center;
      gap: 10px;
      box-sizing: border-box;
      padding: 8px 9px;
      border: 1px solid transparent;
      border-radius: 11px;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      text-decoration: none;
      cursor: pointer;
      transition: background 130ms ease, border-color 130ms ease;
    }

    .row-hit:hover,
    .row.active .row-hit {
      border-color: var(--ms-line);
      background: var(--ms-primary-soft);
    }

    .row-icon {
      display: grid;
      width: 36px;
      height: 36px;
      flex: none;
      place-items: center;
      border-radius: 10px;
      background: var(--ms-primary-soft);
      color: var(--ms-primary-strong);
    }

    .row-icon mat-icon { width: 19px; height: 19px; margin: 0; font-size: 19px; }
    .row-icon.tone-command { background: var(--ms-secondary-soft); color: var(--ms-secondary); }
    .row-icon.tone-recent { background: var(--ms-canvas); color: var(--ms-text-muted); }
    .row-icon.tone-people { background: var(--ms-info-soft); color: var(--ms-info); }
    .row-icon.tone-learning { background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .row-icon.tone-community { background: var(--ms-success-soft); color: var(--ms-success); }

    .row-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 1px; }
    .row-copy strong { overflow: hidden; color: var(--ms-text); font-size: 0.86rem; font-weight: 650; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
    .row-copy mark { background: transparent; color: inherit; font-weight: 800; text-decoration: underline; text-decoration-color: var(--ms-primary); text-underline-offset: 2px; }
    .row-copy .muted { overflow: hidden; color: var(--ms-text-muted); font-size: 0.72rem; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
    .row-go { width: 17px; height: 17px; flex: none; margin: 0 0 0 auto; color: var(--ms-primary-strong); font-size: 17px; opacity: 0.35; transition: opacity 130ms ease, transform 130ms ease; }
    .row.active .row-go, .row-hit:hover .row-go { opacity: 1; transform: translateX(2px); }

    /* Empty + errors ---------------------------------------------------- */
    .palette-empty { display: flex; align-items: center; flex-direction: column; gap: 6px; padding: 38px 20px 34px; text-align: center; }
    .palette-empty-icon { display: grid; width: 58px; height: 58px; place-items: center; border-radius: 50%; background: radial-gradient(circle at 30% 25%, var(--ms-primary-soft), var(--ms-surface-3)); color: var(--ms-primary-strong); }
    .palette-empty-icon mat-icon { width: 27px; height: 27px; font-size: 27px; }
    .palette-empty strong { color: var(--ms-text); font-size: 0.95rem; font-weight: 800; letter-spacing: -0.02em; }
    .palette-empty p { max-width: 32em; margin: 0; color: var(--ms-text-muted); font-size: 0.8rem; line-height: 1.5; }
    .palette-empty-actions { display: flex; gap: 6px; margin-top: 6px; }
    .empty-action { min-height: 38px; padding: 0 12px; border: 1px solid var(--ms-line); border-radius: 9px; background: var(--ms-surface); color: var(--ms-text); font: inherit; font-size: 0.72rem; font-weight: 700; cursor: pointer; }
    .empty-action:hover { border-color: var(--ms-primary); color: var(--ms-primary-strong); }
    .empty-action.is-primary { border-color: var(--ms-primary); background: var(--ms-primary-soft); color: var(--ms-primary-strong); }

    .palette-error { display: flex; flex: none; align-items: center; gap: 7px; margin: 8px 10px 0; padding: 9px 10px; border-radius: 9px; background: var(--ms-error-soft); color: var(--ms-error); font-size: 0.72rem; }
    .palette-error mat-icon { width: 17px; height: 17px; margin: 0; font-size: 17px; }
    .palette-error span { min-width: 0; flex: 1; }
    .palette-error button { border: 0; background: transparent; color: inherit; font: inherit; font-weight: 800; text-decoration: underline; cursor: pointer; }

    /* Footer ------------------------------------------------------------ */
    .palette-foot { display: flex; flex: none; align-items: center; gap: 10px; padding: 8px 14px; border-top: 1px solid var(--ms-line); background: var(--ms-surface-2); font-size: 0.68rem; color: var(--ms-text-muted); }
    .hint-keys { display: flex; align-items: center; gap: 12px; }
    .hint-keys span { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
    .palette-count { margin-left: auto; font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; }

    @keyframes palette-in {
      from { opacity: 0; transform: translateY(-6px) scale(0.985); }
      to { opacity: 1; transform: none; }
    }

    @media (prefers-reduced-motion: no-preference) {
      .palette { animation: palette-in 160ms cubic-bezier(0.2, 0.8, 0.2, 1); }
    }

    /* Mobile search sheet ---------------------------------------------- */
    @media (max-width: 599.98px) {
      .palette {
        width: 100%;
        max-height: calc(92dvh - var(--ms-safe-top));
        border: 0;
        border-radius: 22px 22px 0 0;
      }

      .palette-grabber {
        display: block;
        width: 38px;
        height: 4px;
        flex: none;
        margin: 8px auto 2px;
        border-radius: 999px;
        background: var(--ms-line-strong);
      }

      .palette-head { padding: 5px 12px 10px; }
      .palette-search-row { gap: 6px; }
      .palette-search { min-height: 48px; padding: 0 6px 0 8px; border-radius: 13px; }
      .palette-search-icon { width: 28px; height: 28px; }
      .palette-input { height: 46px; font-size: 1rem; }
      .palette-esc { display: none; }

      .palette-cancel {
        display: inline-flex;
        min-height: 44px;
        align-items: center;
        flex: none;
        padding: 0 3px;
        border: 0;
        background: transparent;
        color: var(--ms-primary-strong);
        font: inherit;
        font-size: 0.82rem;
        font-weight: 750;
        cursor: pointer;
      }

      .palette-scopes { flex-wrap: nowrap; margin: 8px 0 0; padding: 0; }
      .scope-full { display: none; }
      .scope-short { display: inline; }
      .scope-chip { min-width: 0; min-height: 36px; flex: 1; justify-content: center; gap: 4px; padding: 0 4px; font-size: 0.7rem; white-space: nowrap; }

      .palette-body { padding: 4px 8px calc(10px + var(--ms-safe-bottom)); }

      .sec-head { position: sticky; top: 0; z-index: 2; padding: 7px 8px 6px; }
      .sec-title { font-size: 0.66rem; }
      .row-hit { min-height: 64px; padding: 9px 10px; }
      .row-icon { width: 40px; height: 40px; border-radius: 12px; }
      .row-icon mat-icon { width: 21px; height: 21px; font-size: 21px; }
      .row-copy strong { font-size: 0.9rem; }
      .row-copy .muted { font-size: 0.78rem; }

      .palette-foot { justify-content: center; padding: 8px 12px calc(8px + var(--ms-safe-bottom)); }
      .hint-keys { display: none; }
      .palette-count { margin: 0; }

      .palette-empty { padding: 32px 16px 28px; }

      @media (prefers-reduced-motion: no-preference) {
        .palette { animation: palette-sheet-in 210ms cubic-bezier(0.2, 0.8, 0.2, 1); }
      }
    }

    @keyframes palette-sheet-in {
      from { opacity: 0.65; transform: translateY(18px); }
      to { opacity: 1; transform: none; }
    }
  `],
})
export class SearchPaletteComponent implements AfterViewInit {
  private readonly search = inject(SearchService);
  private readonly router = inject(Router);
  private readonly dialogRef = inject(MatDialogRef<SearchPaletteComponent>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef);
  private readonly themes = inject(ThemeTogglerService);
  private readonly auth = inject(AuthService);
  private readonly terms = new Subject<{ value: string; gen: number }>();
  /** Only the newest query may publish results (short/command queries cancel). */
  private searchGeneration = 0;

  @ViewChild('box') private box?: ElementRef<HTMLInputElement>;

  protected readonly query = signal('');
  protected readonly searching = signal(false);
  protected readonly touched = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly active = signal(0);
  protected readonly results = signal<SearchResults | null>(null);
  protected readonly scope = signal<SearchScope>('all');

  protected readonly scopes: Array<{ key: SearchScope; label: string; short: string; icon: string }> = [
    { key: 'all', label: 'Everything', short: 'All', icon: 'apps' },
    { key: 'people', label: 'People', short: 'People', icon: 'group' },
    { key: 'learning', label: 'Learning', short: 'Learn', icon: 'school' },
    { key: 'community', label: 'Community', short: 'Posts', icon: 'forum' },
  ];

  private readonly commands: Array<{ label: string; sub: string; keywords: string; run: () => void }> = [
    { label: 'Go to Pipeline', sub: 'My follow-ups', keywords: 'pipeline follow ups deals', run: () => this.go('/dashboard/prospects/pipeline') },
    { label: 'Go to Activation board', sub: 'Who needs you next', keywords: 'activation board team coach', run: () => this.go('/dashboard/mentorship/team/activation') },
    { label: 'Go to My partners', sub: 'Your direct partners', keywords: 'partners downline team members', run: () => this.go('/dashboard/mentorship/partners/my-partners') },
    { label: 'Add someone', sub: 'New contact', keywords: 'add create contact prospect new', run: () => this.go('/dashboard/prospects/new') },
    { label: 'Start a campaign', sub: 'Fund central acquisition', keywords: 'start campaign growth fund', run: () => this.go('/dashboard/campaigns') },
    { label: 'Toggle theme', sub: 'Light / dark', keywords: 'theme dark light mode display', run: () => this.themes.toggle() },
    { label: 'Sign out', sub: 'End this session', keywords: 'sign out logout exit quit', run: () => this.signOut() },
  ];

  /** Flat rows across sections (single keyboard order). */
  protected readonly flat = computed<PaletteRow[]>(() => {
    const q = this.query().trim();
    if (q.startsWith('>')) {
      const needle = q.slice(1).trim().toLowerCase();
      return this.commands
        .filter((c) => !needle || `${c.label} ${c.sub} ${c.keywords}`.toLowerCase().includes(needle))
        .map((c) => ({ section: 'Commands', icon: 'bolt', label: c.label, sub: c.sub, run: c.run }));
    }
    const out: PaletteRow[] = [];
    if (!q) {
      for (const r of readRecents()) out.push(r);
      for (const c of this.commands.slice(0, 5)) {
        out.push({ section: 'Suggested', icon: 'bolt', label: c.label, sub: c.sub, run: c.run });
      }
      return out;
    }
    const r = this.results();
    if (!r) return out;
    this.pushGroups(out, r);
    return out.filter((row) => this.inScope(row.section));
  });

  protected readonly sections = computed<PaletteSection[]>(() => {
    const groups = new Map<string, PaletteSection>();
    this.flat().forEach((row, index) => {
      const meta = SECTION_META[row.section] ?? { icon: row.icon };
      if (!groups.has(row.section)) {
        groups.set(row.section, { name: row.section, icon: meta.icon, more: meta.more, rows: [] });
      }
      groups.get(row.section)!.rows.push({ ...row, index });
    });
    return [...groups.values()];
  });

  protected readonly showScopes = computed(() => {
    const q = this.query().trim();
    return q.length >= 2 && !q.startsWith('>');
  });

  protected readonly scopeLabel = computed(() => {
    switch (this.scope()) {
      case 'people': return 'people';
      case 'learning': return 'learning';
      case 'community': return 'community';
      default: return 'the whole workspace';
    }
  });

  protected readonly shortQuery = computed(() => {
    const q = this.query().trim();
    return q.length === 1 && !q.startsWith('>');
  });

  constructor() {
    this.terms
      .pipe(
        debounceTime(300),
        switchMap(({ value, gen }) => {
          const q = value.trim();
          if (q.length < 2 || q.startsWith('>')) return EMPTY;
          this.searching.set(true);
          return this.search.query(value).pipe(
            map((res) => ({ gen, res })),
            catchError((err: ApiError) => of({ gen, err })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result.gen !== this.searchGeneration) return;
        this.searching.set(false);
        if ('err' in result) {
          this.error.set(result.err.message);
          this.results.set(null);
          return;
        }
        this.results.set(result.res.data ?? null);
      });
  }

  ngAfterViewInit(): void {
    window.setTimeout(() => this.box?.nativeElement.focus(), 0);
  }

  protected activeOptionId(): string | null {
    return this.flat().length ? this.optionId(this.active()) : null;
  }

  protected optionId(index: number): string {
    return `palette-option-${index}`;
  }

  protected toneFor(section: string): string {
    if (section === 'Members' || section === 'Prospects') return 'tone-people';
    if (section === 'Courses') return 'tone-learning';
    if (section === 'Posts') return 'tone-community';
    if (section === 'Recent') return 'tone-recent';
    return 'tone-command';
  }

  private inScope(section: string): boolean {
    switch (this.scope()) {
      case 'people': return section === 'Members' || section === 'Prospects';
      case 'learning': return section === 'Courses';
      case 'community': return section === 'Posts';
      default: return true;
    }
  }

  private pushGroups(out: PaletteRow[], r: SearchResults): void {
    const take = (section: string, hits: SearchHit[], toRow: (h: SearchHit) => { label: string; sub: string; link?: string }) => {
      const icon = SECTION_META[section]?.icon ?? 'search';
      for (const h of hits.slice(0, 6)) out.push({ section, icon, ...toRow(h) });
    };
    take('Members', r.members, (h) => ({
      label: h.name || `@${h.username ?? ''}`,
      sub: `@${h.username ?? ''}`,
      link: h.id ? `/dashboard/mentorship/partners/my-partners/detail/${h.id}` : '/dashboard/mentorship/partners/my-partners',
    }));
    take('Prospects', r.prospects, (h) => ({
      label: h.name || 'Unnamed',
      sub: h.stage ?? '',
      link: h.id ? `/dashboard/prospects/detail/${h.id}` : '/dashboard/prospects/pipeline',
    }));
    take('Courses', r.courses, (h) => ({
      label: h.title || '',
      sub: h.tagline ?? '',
      link: h.id ? `/dashboard/training/courses/${h.id}` : '/dashboard/training/courses',
    }));
    take('Posts', r.posts, (h) => ({
      label: h.title || '',
      sub: h.kind ?? '',
      link: '/dashboard/community',
    }));
  }

  protected setScope(scope: SearchScope): void {
    this.scope.set(scope);
    this.active.set(0);
  }

  protected setActive(row: IndexedRow): void {
    this.active.set(row.index);
    this.scrollActiveIntoView();
  }

  protected highlightHtml(label: string): string {
    const q = this.query().trim().replace(/^>/, '').trim();
    if (!q) return this.escapeHtml(label);
    const lower = label.toLowerCase();
    const needle = q.toLowerCase();
    const out: string[] = [];
    let i = 0;
    for (;;) {
      const at = lower.indexOf(needle, i);
      if (at < 0) break;
      if (at > i) out.push(this.escapeHtml(label.slice(i, at)));
      out.push(`<mark>${this.escapeHtml(label.slice(at, at + needle.length))}</mark>`);
      i = at + needle.length;
    }
    out.push(this.escapeHtml(label.slice(i)));
    return out.join('');
  }

  private escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[char] as string));
  }

  private scrollActiveIntoView(): void {
    requestAnimationFrame(() => {
      this.host.nativeElement
        ?.querySelector?.('[data-active="true"]')
        ?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  private go(link: string): void {
    this.close();
    void this.router.navigateByUrl(link);
  }

  private signOut(): void {
    this.auth.signOut().subscribe({
      next: () => this.finishSignOut(),
      error: () => this.finishSignOut(),
    });
  }

  private finishSignOut(): void {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch { /* storage may be unavailable */ }
    this.close();
    void this.router.navigate(['/'], { replaceUrl: true });
  }

  /** One entry point for click, hover-commit and Enter: links record recents. */
  protected activate(row: PaletteRow): void {
    if (row.link) {
      pushRecent(row);
      this.go(row.link);
    } else {
      row.run?.();
      this.close();
    }
  }

  protected push(value: string): void {
    this.query.set(value);
    this.active.set(0);
    const gen = ++this.searchGeneration;
    const t = value.trim();
    const searching = t.length >= 2 && !t.startsWith('>');
    this.error.set(null);
    this.touched.set(searching || t.length > 0);
    if (!searching) {
      this.results.set(null);
      this.searching.set(false);
    }
    this.terms.next({ value, gen });
  }

  protected retry(): void {
    this.push(this.query());
  }

  protected startCommand(): void {
    this.push('>');
    this.box?.nativeElement.focus();
  }

  protected onKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    const rows = this.flat();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (rows.length > 0) {
        this.active.set((this.active() + 1) % rows.length);
        this.scrollActiveIntoView();
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (rows.length > 0) {
        this.active.set((this.active() - 1 + rows.length) % rows.length);
        this.scrollActiveIntoView();
      }
    } else if (event.key === 'Enter') {
      const row = rows[this.active()];
      if (row) {
        event.preventDefault();
        this.activate(row);
      }
    }
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
