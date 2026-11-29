import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatBottomSheetRef, MAT_BOTTOM_SHEET_DATA } from '@angular/material/bottom-sheet';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CONTACT_STATUSES } from '../contacts.service';
import {
  CONTACT_SORT_OPTIONS,
  ContactChannel,
  ContactSortMode,
  ContactsFilterData,
} from '../contacts-workspace.types';

/** Native bottom-sheet filters for the mobile prospect book. */
@Component({
  selector: 'async-contacts-filter-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatIconModule],
  template: `
    <div class="filter-sheet" role="dialog" aria-modal="true" aria-label="Filter prospects">
      <span class="sheet-handle" aria-hidden="true"></span>

      <header class="filter-head">
        <div>
          <p class="eyebrow">Refine the book</p>
          <h2>Filter prospects</h2>
        </div>
        <button mat-icon-button type="button" (click)="close()" aria-label="Close filters">
          <mat-icon>close</mat-icon>
        </button>
      </header>

      <div class="filter-scroll">
        <label class="field">
          <span class="field-label">Stage</span>
          <span class="select-wrap">
            <select [ngModel]="status" (ngModelChange)="status = $event" aria-label="Filter by stage">
              <option value="">All stages</option>
              @for (stage of statuses; track stage) {
                <option [value]="stage">{{ stage }}</option>
              }
            </select>
            <mat-icon aria-hidden="true">expand_more</mat-icon>
          </span>
        </label>

        <fieldset class="filter-group">
          <legend>Channel</legend>
          <div class="segmented" role="group" aria-label="Filter by channel">
            @for (option of channels; track option.id) {
              <button
                type="button"
                class="segment"
                [class.is-active]="channel === option.id"
                [attr.aria-pressed]="channel === option.id"
                (click)="channel = option.id">
                {{ option.label }}
              </button>
            }
          </div>
        </fieldset>

        <fieldset class="filter-group">
          <legend>Sort by</legend>
          <div class="sort-list">
            @for (option of sortOptions; track option.id) {
              <button
                type="button"
                class="sort-option"
                [class.is-active]="sort === option.id"
                [attr.aria-pressed]="sort === option.id"
                (click)="sort = option.id">
                <span class="sort-icon" aria-hidden="true"><mat-icon>{{ option.icon }}</mat-icon></span>
                <span>{{ option.label }}</span>
                <span class="sort-check" aria-hidden="true">
                  <mat-icon>{{ sort === option.id ? 'check' : '' }}</mat-icon>
                </span>
              </button>
            }
          </div>
        </fieldset>

        <p class="sheet-note">
          <mat-icon aria-hidden="true">info</mat-icon>
          Stage and channel filters stack on top of the quick segment you already picked.
        </p>
      </div>

      <footer class="sheet-actions">
        <button class="reset-btn" type="button" (click)="reset()">Reset</button>
        <button class="apply-btn" type="button" (click)="apply()">
          <mat-icon aria-hidden="true">filter_alt</mat-icon>
          Apply filters
        </button>
      </footer>
    </div>
  `,
  styles: [`
    :host {
      display: flex;
      min-height: 0;
      flex: 1 1 auto;
    }

    .filter-sheet {
      display: flex;
      min-height: 0;
      flex: 1;
      flex-direction: column;
      width: 100%;
      max-width: 560px;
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

    .filter-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 4px 16px 10px;
      border-bottom: 1px solid var(--ms-line);
    }

    .eyebrow {
      margin: 0;
      color: var(--ms-primary-strong);
      font-size: 0.58rem;
      font-weight: 800;
      letter-spacing: 0.11em;
      text-transform: uppercase;
    }

    .filter-head h2 {
      margin: 2px 0 0;
      font-family: var(--ms-font-display);
      font-size: 1.12rem;
      letter-spacing: -0.03em;
    }

    .filter-scroll {
      display: flex;
      min-height: 0;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 16px;
      padding: 14px 16px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .field-label,
    .filter-group legend {
      color: var(--ms-text-muted);
      font-size: 0.61rem;
      font-weight: 800;
      letter-spacing: 0.09em;
      text-transform: uppercase;
    }

    .select-wrap {
      position: relative;
      display: flex;
      align-items: center;
      min-height: 48px;
      border: 1px solid var(--ms-line);
      border-radius: 13px;
      background: var(--ms-canvas);
    }

    .select-wrap select {
      width: 100%;
      min-height: 48px;
      padding: 0 40px 0 13px;
      border: 0;
      outline: 0;
      appearance: none;
      background: transparent;
      color: var(--ms-text);
      font: inherit;
      font-size: 0.84rem;
      font-weight: 650;
    }

    .select-wrap mat-icon {
      position: absolute;
      right: 12px;
      width: 19px;
      height: 19px;
      color: var(--ms-text-muted);
      font-size: 19px;
      pointer-events: none;
    }

    .filter-group {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }

    .filter-group legend {
      margin-bottom: 7px;
      padding: 0;
    }

    .segmented {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 4px;
      padding: 3px;
      border: 1px solid var(--ms-line);
      border-radius: 13px;
      background: var(--ms-canvas);
    }

    .segment {
      min-height: 42px;
      padding: 0 6px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: var(--ms-text-muted);
      font: inherit;
      font-size: 0.74rem;
      font-weight: 700;
      cursor: pointer;
    }

    .segment.is-active {
      background: var(--ms-surface);
      color: var(--ms-primary-strong);
      box-shadow: var(--ms-shadow-sm);
    }

    .sort-list {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border: 1px solid var(--ms-line);
      border-radius: 14px;
    }

    .sort-option {
      display: flex;
      min-height: 48px;
      align-items: center;
      gap: 9px;
      padding: 5px 11px;
      border: 0;
      border-top: 1px solid var(--ms-line);
      background: var(--ms-surface);
      color: var(--ms-text);
      font: inherit;
      font-size: 0.8rem;
      text-align: left;
      cursor: pointer;
    }

    .sort-option:first-child { border-top: 0; }

    .sort-option.is-active {
      background: var(--ms-primary-soft);
      color: var(--ms-primary-strong);
      font-weight: 700;
    }

    .sort-icon {
      display: inline-grid;
      width: 30px;
      height: 30px;
      flex: none;
      place-items: center;
      border-radius: 9px;
      background: var(--ms-canvas);
      color: var(--ms-text-muted);
    }

    .sort-option.is-active .sort-icon {
      background: var(--ms-surface);
      color: var(--ms-primary-strong);
    }

    .sort-icon mat-icon {
      width: 16px;
      height: 16px;
      font-size: 16px;
    }

    .sort-check {
      display: inline-grid;
      width: 22px;
      height: 22px;
      flex: none;
      margin-left: auto;
      place-items: center;
      border: 1px solid var(--ms-line);
      border-radius: 50%;
      color: transparent;
    }

    .sort-option.is-active .sort-check {
      border-color: var(--ms-primary);
      background: var(--ms-primary);
      color: var(--ms-ink);
    }

    .sort-check mat-icon {
      width: 14px;
      height: 14px;
      font-size: 14px;
    }

    .sheet-note {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      margin: 0;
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

    .sheet-actions {
      display: flex;
      flex: none;
      gap: 8px;
      padding: 10px 16px calc(14px + var(--ms-safe-bottom));
      border-top: 1px solid var(--ms-line);
      background: color-mix(in srgb, var(--ms-surface) 94%, transparent);
      backdrop-filter: saturate(160%) blur(14px);
    }

    .reset-btn,
    .apply-btn {
      display: inline-flex;
      min-height: 48px;
      align-items: center;
      justify-content: center;
      gap: 5px;
      border-radius: 13px;
      font: inherit;
      font-size: 0.78rem;
      font-weight: 800;
      cursor: pointer;
    }

    .reset-btn {
      width: 96px;
      flex: none;
      border: 1px solid var(--ms-line);
      background: var(--ms-surface);
      color: var(--ms-text);
    }

    .apply-btn {
      flex: 1;
      border: 0;
      background: linear-gradient(135deg, var(--ms-primary), var(--ms-primary-strong));
      color: var(--ms-ink);
      box-shadow: 0 10px 22px color-mix(in srgb, var(--ms-primary) 26%, transparent);
    }

    .apply-btn mat-icon {
      width: 18px;
      height: 18px;
      font-size: 18px;
    }

    button:focus-visible { outline: 2px solid var(--ms-primary); outline-offset: 2px; }
  `],
})
export class ContactsFilterSheetComponent {
  private readonly sheetRef = inject(MatBottomSheetRef<ContactsFilterSheetComponent>);
  private readonly data = inject<ContactsFilterData>(MAT_BOTTOM_SHEET_DATA);

  protected readonly statuses = CONTACT_STATUSES;
  protected readonly sortOptions = CONTACT_SORT_OPTIONS;
  protected readonly channels: Array<{ id: ContactChannel; label: string }> = [
    { id: 'all', label: 'All channels' },
    { id: 'link', label: 'Link' },
    { id: 'other', label: 'Other' },
  ];

  protected status = this.data.status;
  protected channel: ContactChannel = this.data.channel;
  protected sort: ContactSortMode = this.data.sort;

  protected reset(): void {
    this.status = '';
    this.channel = 'all';
    this.sort = 'attention';
  }

  protected apply(): void {
    this.sheetRef.dismiss({
      status: this.status,
      channel: this.channel,
      sort: this.sort,
    } satisfies ContactsFilterData);
  }

  protected close(): void {
    this.sheetRef.dismiss();
  }
}
