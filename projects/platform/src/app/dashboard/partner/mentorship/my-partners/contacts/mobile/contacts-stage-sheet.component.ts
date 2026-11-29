import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatBottomSheetRef, MAT_BOTTOM_SHEET_DATA } from '@angular/material/bottom-sheet';
import { MatIconModule } from '@angular/material/icon';
import { CONTACT_STATUSES } from '../contacts.service';

/** Bulk stage picker for selected mobile prospects. */
@Component({
  selector: 'async-contacts-stage-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatIconModule],
  template: `
    <div class="stage-sheet" role="dialog" aria-modal="true" aria-label="Move prospects to a stage">
      <span class="sheet-handle" aria-hidden="true"></span>

      <header class="stage-head">
        <div>
          <p class="eyebrow">Bulk coaching</p>
          <h2>Move {{ count }} prospect{{ count === 1 ? '' : 's' }}</h2>
        </div>
        <button type="button" class="close-btn" (click)="close()" aria-label="Close stage picker">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </header>

      <label class="search-box">
        <mat-icon aria-hidden="true">search</mat-icon>
        <input
          type="search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          placeholder="Find a stage"
          aria-label="Search stages"
          maxlength="40" />
        @if (search()) {
          <button type="button" class="clear-btn" (click)="search.set('')" aria-label="Clear stage search">
            <mat-icon aria-hidden="true">close</mat-icon>
          </button>
        }
      </label>

      <div class="stage-scroll">
        @for (stage of filteredStages(); track stage) {
          <button type="button" class="stage-option" (click)="choose(stage)">
            <span class="stage-dot" aria-hidden="true"></span>
            <span>{{ stage }}</span>
            <mat-icon aria-hidden="true">arrow_forward</mat-icon>
          </button>
        } @empty {
          <div class="stage-empty">
            <mat-icon aria-hidden="true">search_off</mat-icon>
            <p>No stage matches “{{ search() }}”.</p>
            <button type="button" (click)="search.set('')">Clear search</button>
          </div>
        }
      </div>

      <p class="sheet-note">
        <mat-icon aria-hidden="true">info</mat-icon>
        The stage change updates the owner's pipeline and keeps a record in the prospect timeline.
      </p>
    </div>
  `,
  styles: [`
    :host {
      display: flex;
      min-height: 0;
      flex: 1 1 auto;
    }

    .stage-sheet {
      display: flex;
      min-height: 0;
      flex: 1;
      width: 100%;
      max-width: 560px;
      flex-direction: column;
      margin: 0 auto;
      background: var(--ms-surface);
      color: var(--ms-text);
    }

    .sheet-handle {
      width: 42px;
      height: 4px;
      flex: none;
      margin: 8px auto 4px;
      border-radius: 999px;
      background: var(--ms-line-strong);
    }

    .stage-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 4px 16px 10px;
    }

    .eyebrow {
      margin: 0;
      color: var(--ms-primary-strong);
      font-size: 0.58rem;
      font-weight: 800;
      letter-spacing: 0.11em;
      text-transform: uppercase;
    }

    .stage-head h2 {
      margin: 2px 0 0;
      font-family: var(--ms-font-display);
      font-size: 1.08rem;
      letter-spacing: -0.03em;
    }

    .close-btn {
      display: grid;
      width: 40px;
      height: 40px;
      flex: none;
      place-items: center;
      border: 1px solid var(--ms-line);
      border-radius: 12px;
      background: var(--ms-canvas);
      color: var(--ms-text);
      cursor: pointer;
    }

    .close-btn mat-icon { width: 19px; height: 19px; font-size: 19px; }

    .search-box {
      display: flex;
      min-height: 46px;
      align-items: center;
      gap: 7px;
      margin: 0 16px 10px;
      padding: 0 8px 0 12px;
      border: 1px solid var(--ms-line);
      border-radius: 13px;
      background: var(--ms-canvas);
    }

    .search-box:focus-within {
      border-color: var(--ms-primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--ms-primary) 14%, transparent);
    }

    .search-box > mat-icon {
      width: 18px;
      height: 18px;
      flex: none;
      color: var(--ms-text-muted);
      font-size: 18px;
    }

    .search-box input {
      width: 100%;
      min-width: 0;
      flex: 1;
      border: 0;
      outline: 0;
      background: transparent;
      color: var(--ms-text);
      font: inherit;
      font-size: 0.82rem;
    }

    .clear-btn {
      display: grid;
      width: 30px;
      height: 30px;
      flex: none;
      place-items: center;
      border: 0;
      border-radius: 50%;
      background: var(--ms-surface);
      color: var(--ms-text-muted);
      cursor: pointer;
    }

    .clear-btn mat-icon { width: 15px; height: 15px; font-size: 15px; }

    .stage-scroll {
      display: flex;
      min-height: 0;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 2px;
      padding: 0 16px 10px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .stage-option {
      display: flex;
      min-height: 48px;
      align-items: center;
      gap: 9px;
      padding: 5px 9px;
      border: 1px solid transparent;
      border-radius: 11px;
      background: transparent;
      color: var(--ms-text);
      font: inherit;
      font-size: 0.82rem;
      text-align: left;
      cursor: pointer;
    }

    .stage-option:active {
      border-color: var(--ms-line);
      background: var(--ms-canvas);
    }

    .stage-option > span:nth-child(2) {
      min-width: 0;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .stage-option > mat-icon {
      width: 17px;
      height: 17px;
      flex: none;
      color: var(--ms-text-muted);
      font-size: 17px;
    }

    .stage-dot {
      width: 8px;
      height: 8px;
      flex: none;
      border-radius: 50%;
      background: var(--ms-primary);
      box-shadow: 0 0 0 3px var(--ms-primary-soft);
    }

    .stage-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 5px;
      padding: 24px 12px;
      color: var(--ms-text-muted);
      text-align: center;
    }

    .stage-empty mat-icon { width: 28px; height: 28px; font-size: 28px; }
    .stage-empty p { margin: 0; font-size: 0.78rem; }
    .stage-empty button { min-height: 40px; border: 0; background: transparent; color: var(--ms-primary-strong); font: inherit; font-size: 0.75rem; font-weight: 750; }

    .sheet-note {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      margin: 0;
      padding: 10px 16px calc(14px + var(--ms-safe-bottom));
      border-top: 1px solid var(--ms-line);
      color: var(--ms-text-muted);
      font-size: 0.7rem;
      line-height: 1.45;
    }

    .sheet-note mat-icon {
      width: 15px;
      height: 15px;
      flex: none;
      margin-top: 1px;
      font-size: 15px;
    }

    button:focus-visible { outline: 2px solid var(--ms-primary); outline-offset: 2px; }
  `],
})
export class ContactsStageSheetComponent {
  private readonly sheetRef = inject(MatBottomSheetRef<ContactsStageSheetComponent, string>);
  protected readonly data = inject<{ count: number }>(MAT_BOTTOM_SHEET_DATA);

  protected readonly count = this.data.count;
  protected readonly statuses = CONTACT_STATUSES;
  protected readonly search = signal('');

  protected readonly filteredStages = computed(() => {
    const term = this.search().trim().toLowerCase();
    if (!term) return this.statuses;
    return this.statuses.filter((stage) => stage.toLowerCase().includes(term));
  });

  protected choose(stage: string): void {
    this.sheetRef.dismiss(stage);
  }

  protected close(): void {
    this.sheetRef.dismiss();
  }
}
