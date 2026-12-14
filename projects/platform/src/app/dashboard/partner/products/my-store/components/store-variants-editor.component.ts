import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { StoreProduct } from '../../../../../core/store/store.models';
import { StoreService } from '../../../../../core/store/store.service';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { UiFeedbackService } from '../../../../../core/ui/ui-feedback.service';

interface VariantRow {
  id: string;
  value: string;
  value2: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  media: Array<{
    type: 'image' | 'video';
    url: string;
    thumbnailUrl: string;
    width: number | null;
    height: number | null;
    duration: number | null;
    order: number;
  }>;
}

/** One-option variant editor for a store listing (Size, Shade, etc.). */
@Component({
  selector: 'async-store-variants-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="editor-backdrop" role="dialog" aria-modal="true" aria-label="Product options">
      <section class="editor-card">
        <header>
          <div>
            <p>Product options</p>
            <h2>{{ product().name }}</h2>
          </div>
          <button mat-icon-button type="button" (click)="closed.emit()" aria-label="Close options editor">
            <mat-icon aria-hidden="true">close</mat-icon>
          </button>
        </header>

        <p class="intro">Add one option such as Size or Shade. Each value can have its own price and stock.</p>

        <label class="option-name">
          <span>First option name</span>
          <input maxlength="40" [value]="optionName()" (input)="optionName.set($any($event.target).value)" placeholder="e.g. Colour">
        </label>

        <label class="option-name">
          <span>Second option name <small>Optional</small></span>
          <input maxlength="40" [value]="optionName2()" (input)="optionName2.set($any($event.target).value)" placeholder="e.g. Size">
        </label>

        <div class="combo-builder">
          <div class="combo-copy">
            <strong>Generate combinations</strong>
            <small>Enter values separated by commas. Existing matching rows keep their price, stock and media.</small>
          </div>
          <label>
            <span>{{ optionName().trim() || 'First option' }} values</span>
            <input maxlength="500" [value]="firstValues()" (input)="firstValues.set($any($event.target).value)" placeholder="e.g. Black, White, Navy">
          </label>
          @if (optionName2().trim()) {
            <label>
              <span>{{ optionName2().trim() }} values</span>
              <input maxlength="500" [value]="secondValues()" (input)="secondValues.set($any($event.target).value)" placeholder="e.g. Small, Medium, Large">
            </label>
          }
          <div class="combo-actions">
            <button mat-stroked-button type="button" (click)="generateCombinations()">
              <mat-icon aria-hidden="true">auto_awesome</mat-icon>
              Generate {{ comboCount() }} {{ comboCount() === 1 ? 'row' : 'rows' }}
            </button>
          </div>
          @if (generateMessage(); as message) {
            <p class="combo-message" [class.is-error]="generateError()">{{ message }}</p>
          }
        </div>

        <div class="variant-head" [class.has-second]="!!optionName2().trim()" aria-hidden="true">
          <span>{{ optionName().trim() || 'Value' }}</span>
          @if (optionName2().trim()) { <span>{{ optionName2().trim() }}</span> }
          <span>Price (₦)</span>
          <span>Was (₦)</span>
          <span>Stock</span>
          <span>Media</span>
          <span></span>
        </div>

        <div class="variant-rows">
          @for (row of rows(); track row.id; let i = $index) {
            <div class="variant-row" [class.has-second]="!!optionName2().trim()">
              <input maxlength="60" [value]="row.value" (input)="update(i, 'value', $any($event.target).value)" placeholder="e.g. Black" [attr.aria-label]="'First option value ' + (i + 1)">
              @if (optionName2().trim()) {
                <input maxlength="60" [value]="row.value2" (input)="update(i, 'value2', $any($event.target).value)" placeholder="e.g. Medium" [attr.aria-label]="'Second option value ' + (i + 1)">
              }
              <input type="number" min="0" step="0.01" [value]="row.price" (input)="update(i, 'price', $any($event.target).value)" [attr.aria-label]="'Price for ' + (row.value || 'option ' + (i + 1))">
              <input type="number" min="0" step="0.01" [value]="row.compareAtPrice" (input)="update(i, 'compareAtPrice', $any($event.target).value)" placeholder="Optional" [attr.aria-label]="'Compare-at price for ' + (row.value || 'option ' + (i + 1))">
              <input type="number" min="0" [value]="row.stock" (input)="update(i, 'stock', $any($event.target).value)" [attr.aria-label]="'Stock for ' + (row.value || 'option ' + (i + 1))">
              <div class="variant-media">
                @for (media of row.media; track media.url; let m = $index) {
                  <span class="media-chip">
                    @if (media.type === 'video') {
                      <mat-icon aria-hidden="true">videocam</mat-icon>
                    } @else {
                      <img [src]="media.thumbnailUrl || media.url" alt="">
                    }
                    <button type="button" (click)="removeMedia(i, m)" aria-label="Remove media">×</button>
                  </span>
                }
                <label class="media-add" [class.is-busy]="uploadingIndex() === i">
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm,video/quicktime" (change)="uploadMedia(i, $event)" [disabled]="uploadingIndex() !== null || row.media.length >= 3">
                  <mat-icon aria-hidden="true">{{ uploadingIndex() === i ? 'hourglass_top' : 'add_photo_alternate' }}</mat-icon>
                </label>
              </div>
              <button mat-icon-button type="button" (click)="removeRow(i)" aria-label="Remove option value">
                <mat-icon aria-hidden="true">delete_outline</mat-icon>
              </button>
            </div>
          }
        </div>

        <button mat-stroked-button type="button" class="add-row" (click)="addRow()">
          <mat-icon aria-hidden="true">add</mat-icon>
          Add another value
        </button>

        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }

        <footer>
          @if (product().variants?.length) {
            <button mat-button type="button" color="warn" (click)="clearOptions()" [disabled]="saving()">
              Remove all options
            </button>
          }
          <span class="spacer"></span>
          <button mat-stroked-button type="button" (click)="closed.emit()" [disabled]="saving()">Cancel</button>
          <button mat-flat-button color="primary" type="button" (click)="save()" [disabled]="saving()">
            {{ saving() ? 'Saving…' : 'Save options' }}
          </button>
        </footer>
      </section>
    </div>
  `,
  styles: [`
    .editor-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1200;
      display: grid;
      place-items: center;
      padding: 18px;
      background: color-mix(in srgb, var(--ms-ink) 42%, transparent);
      backdrop-filter: blur(4px);
    }
    .editor-card {
      width: min(680px, 100%);
      max-height: min(86vh, 760px);
      overflow: auto;
      padding: 18px;
      border: 1px solid var(--ms-line);
      border-radius: var(--ms-radius-lg);
      background: var(--ms-surface);
      box-shadow: 0 24px 70px color-mix(in srgb, var(--ms-shadow) 28%, transparent);
    }
    header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    header p { margin: 0; color: var(--ms-primary-strong); font-size: 0.68rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
    header h2 { margin: 2px 0 0; font-size: 1.1rem; }
    .intro { margin: 8px 0 14px; color: var(--ms-text-muted); font-size: 0.82rem; line-height: 1.45; }
    .option-name { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
    .option-name span { color: var(--ms-text-muted); font-size: 0.68rem; font-weight: 700; text-transform: uppercase; }
    .combo-builder {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 8px;
      margin: 2px 0 14px;
      padding: 10px;
      border: 1px dashed var(--ms-line-strong);
      border-radius: 10px;
      background: var(--ms-canvas);
    }
    .combo-copy { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 2px; }
    .combo-copy strong { font-size: 0.8rem; }
    .combo-copy small { color: var(--ms-text-muted); font-size: 0.7rem; line-height: 1.4; }
    .combo-builder label { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .combo-builder label span { color: var(--ms-text-muted); font-size: 0.62rem; font-weight: 700; text-transform: uppercase; }
    .combo-actions { grid-column: 1 / -1; }
    .combo-actions button { min-height: 34px; font-size: 0.72rem; }
    .combo-message { grid-column: 1 / -1; margin: 0; color: var(--ms-success); font-size: 0.72rem; }
    .combo-message.is-error { color: var(--ms-error); }
    input {
      width: 100%;
      min-width: 0;
      min-height: 38px;
      padding: 0 9px;
      border: 1px solid var(--ms-line);
      border-radius: 8px;
      background: var(--ms-surface);
      color: var(--ms-text);
      font: inherit;
      font-size: 0.8rem;
    }
    .variant-head, .variant-row {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(80px, 0.7fr) minmax(80px, 0.7fr) minmax(64px, 0.5fr) 54px 36px;
      gap: 5px;
      align-items: center;
    }
    .variant-head.has-second, .variant-row.has-second {
      grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.2fr) minmax(80px, 0.7fr) minmax(80px, 0.7fr) minmax(64px, 0.5fr) 54px 36px;
    }
    .variant-head { margin-bottom: 4px; color: var(--ms-text-muted); font-size: 0.62rem; font-weight: 700; text-transform: uppercase; }
    .variant-rows { display: flex; flex-direction: column; gap: 5px; }
    .variant-row button { color: var(--ms-error); }
    .variant-media { display: flex; align-items: center; gap: 3px; min-height: 38px; }
    .media-chip {
      position: relative;
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      overflow: hidden;
      border: 1px solid var(--ms-line);
      border-radius: 6px;
      background: var(--ms-canvas);
      color: var(--ms-text-muted);
      flex: none;
    }
    .media-chip img { width: 100%; height: 100%; object-fit: cover; }
    .media-chip mat-icon { width: 16px; height: 16px; font-size: 16px; }
    .media-chip button {
      position: absolute;
      top: -3px;
      right: -3px;
      display: grid;
      place-items: center;
      width: 14px;
      height: 14px;
      min-height: 0;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: var(--ms-error);
      color: #fff;
      font-size: 10px;
      line-height: 1;
      cursor: pointer;
    }
    .media-add {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border: 1px dashed var(--ms-line-strong);
      border-radius: 6px;
      color: var(--ms-text-muted);
      cursor: pointer;
      flex: none;
    }
    .media-add.is-busy { opacity: 0.6; cursor: default; }
    .media-add input { display: none; }
    .media-add mat-icon { width: 16px; height: 16px; font-size: 16px; }
    .add-row { margin-top: 8px; min-height: 36px; font-size: 0.75rem; }
    .error { margin: 10px 0 0; color: var(--ms-error); font-size: 0.78rem; }
    footer { display: flex; align-items: center; gap: 6px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--ms-line); }
    .spacer { flex: 1; }
    @media (max-width: 620px) {
      .editor-backdrop { padding: 10px; align-items: end; }
      .editor-card { border-radius: 18px 18px 0 0; max-height: 90vh; }
      .combo-builder { grid-template-columns: minmax(0, 1fr); }
      .variant-head { display: none; }
      .variant-row, .variant-row.has-second { grid-template-columns: 1fr 1fr; padding: 8px; border: 1px solid var(--ms-line); border-radius: 10px; }
      .variant-row input:first-child { grid-column: 1 / -1; }
      .variant-row.has-second input:nth-child(2) { grid-column: 1 / -1; }
      .variant-media { grid-column: 1 / -1; }
      .variant-row > button:last-child { grid-column: 1 / -1; justify-self: end; }
      footer { flex-wrap: wrap; }
    }
  `],
})
export class StoreVariantsEditorComponent implements OnInit {
  private readonly storeApi = inject(StoreService);
  private readonly ui = inject(UiFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  readonly product = input.required<StoreProduct>();
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly optionName = signal('');
  protected readonly optionName2 = signal('');
  protected readonly rows = signal<VariantRow[]>([]);
  protected readonly firstValues = signal('');
  protected readonly secondValues = signal('');
  protected readonly generateMessage = signal('');
  protected readonly generateError = signal(false);
  protected readonly saving = signal(false);
  protected readonly uploadingIndex = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const product = this.product();
    this.optionName.set(product.optionName ?? '');
    this.optionName2.set(product.optionName2 ?? '');
    const variants = product.variants ?? [];
    this.rows.set(
      variants.length > 0
        ? variants.map((variant) => ({
          id: variant.id,
          value: variant.value,
          value2: variant.value2 ?? '',
          price: String(variant.price),
          compareAtPrice: String(variant.compareAtPrice || ''),
          stock: String(variant.stock),
          media: (variant.media ?? []).map((item, index) => ({
            type: item.type === 'video' ? 'video' : 'image',
            url: item.url,
            thumbnailUrl: item.thumbnailUrl || '',
            width: item.width ?? null,
            height: item.height ?? null,
            duration: item.duration ?? null,
            order: item.order ?? index,
          })),
        }))
        : [{
          id: `new_${Date.now()}`,
          value: '',
          value2: '',
          price: String(product.retailPrice || ''),
          compareAtPrice: String(product.compareAtPrice || ''),
          stock: String(product.stock || ''),
          media: [],
        }],
    );
  }

  protected update(index: number, field: keyof Omit<VariantRow, 'id' | 'media'>, value: unknown): void {
    this.rows.update((rows) => rows.map((row, i) => (
      i === index ? { ...row, [field]: String(value ?? '') } : row
    )));
  }

  protected comboCount(): number {
    const first = this.parseValues(this.firstValues());
    if (first.length === 0) return 0;
    const second = this.optionName2().trim() ? this.parseValues(this.secondValues()) : [''];
    return first.length * second.length;
  }

  protected generateCombinations(): void {
    const optionName = this.optionName().trim();
    if (!optionName) {
      this.generateError.set(true);
      this.generateMessage.set('Name the first option before generating combinations.');
      return;
    }
    const first = this.parseValues(this.firstValues());
    if (first.length === 0) {
      this.generateError.set(true);
      this.generateMessage.set(`Add at least one ${optionName} value.`);
      return;
    }
    const secondName = this.optionName2().trim();
    const second = secondName ? this.parseValues(this.secondValues()) : [''];
    if (secondName && second.length === 0) {
      this.generateError.set(true);
      this.generateMessage.set(`Add at least one ${secondName} value.`);
      return;
    }
    const total = first.length * second.length;
    if (total > 50) {
      this.generateError.set(true);
      this.generateMessage.set(`That creates ${total} combinations. A listing supports up to 50.`);
      return;
    }
    const existing = new Map(this.rows().map((row) => [this.comboKey(row.value, row.value2), row]));
    const template = this.rows()[0];
    const fallbackPrice = template?.price || String(this.product().retailPrice || '');
    const fallbackCompareAt = template?.compareAtPrice || '';
    const next: VariantRow[] = [];
    for (const value of first) {
      for (const value2 of second) {
        const match = existing.get(this.comboKey(value, value2));
        next.push(match ?? {
          id: `new_${Date.now()}_${next.length}`,
          value,
          value2,
          price: fallbackPrice,
          compareAtPrice: fallbackCompareAt,
          stock: '0',
          media: [],
        });
      }
    }
    this.rows.set(next);
    this.generateError.set(false);
    this.generateMessage.set(`Generated ${total} combination${total === 1 ? '' : 's'}. Set price and stock for each row.`);
  }

  private parseValues(value: string): string[] {
    const seen = new Set<string>();
    const values: string[] = [];
    for (const raw of String(value ?? '').split(/[,\n]/)) {
      const clean = raw.trim().slice(0, 60);
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      values.push(clean);
    }
    return values;
  }

  private comboKey(value: string, value2: string): string {
    return `${String(value ?? '').trim().toLowerCase()}|||${String(value2 ?? '').trim().toLowerCase()}`;
  }

  protected addRow(): void {
    const last = this.rows()[this.rows().length - 1];
    this.rows.update((rows) => [
      ...rows,
      {
        id: `new_${Date.now()}_${rows.length}`,
        value: '',
        value2: '',
        price: last?.price ?? String(this.product().retailPrice || ''),
        compareAtPrice: last?.compareAtPrice ?? '',
        stock: '0',
        media: [],
      },
    ]);
  }

  protected removeRow(index: number): void {
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected removeMedia(index: number, mediaIndex: number): void {
    this.rows.update((rows) => rows.map((row, i) => (
      i === index ? { ...row, media: row.media.filter((_, m) => m !== mediaIndex) } : row
    )));
  }

  protected uploadMedia(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file || this.uploadingIndex() !== null) return;
    const video = file.type.startsWith('video/');
    if (!video && file.size > 8 * 1024 * 1024) {
      this.error.set('Images must be 8 MB or smaller.');
      return;
    }
    if (video && file.size > 50 * 1024 * 1024) {
      this.error.set('Videos must be 50 MB or smaller.');
      return;
    }
    this.uploadingIndex.set(index);
    this.error.set(null);
    this.storeApi.uploadMedia(file).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.uploadingIndex.set(null)),
    ).subscribe({
      next: (response) => {
        const media = response.data;
        this.rows.update((rows) => rows.map((row, i) => (
          i === index
            ? {
              ...row,
              media: [
                ...row.media,
                {
                  type: media.type,
                  url: media.url,
                  thumbnailUrl: media.thumbnailUrl,
                  width: media.width,
                  height: media.height,
                  duration: media.duration,
                  order: row.media.length,
                },
              ].slice(0, 3),
            }
            : row
        )));
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected save(): void {
    if (this.saving()) return;
    const optionName = this.optionName().trim();
    const optionName2 = this.optionName2().trim();
    const rows = this.rows().filter((row) => row.value.trim());
    if (!optionName) { this.error.set('Name the first option, for example Colour or Size.'); return; }
    if (optionName2 && optionName2.toLowerCase() === optionName.toLowerCase()) {
      this.error.set('Give the second option a different name.');
      return;
    }
    if (rows.length === 0) { this.error.set('Add at least one option value.'); return; }
    if (optionName2 && rows.some((row) => !row.value2.trim())) {
      this.error.set(`Choose a ${optionName2} for every row.`);
      return;
    }
    const variants = rows.map((row) => ({
      id: row.id.startsWith('new_') ? undefined : row.id,
      value: row.value.trim(),
      value2: optionName2 ? row.value2.trim() : '',
      price: Number(row.price),
      compareAtPrice: Number(row.compareAtPrice) || 0,
      stock: Math.max(Math.floor(Number(row.stock) || 0), 0),
      media: row.media,
    }));
    if (variants.some((variant) => !Number.isFinite(variant.price) || variant.price <= 0)) {
      this.error.set('Every option value needs a price above zero.');
      return;
    }
    if (variants.some((variant) => variant.compareAtPrice > 0 && variant.compareAtPrice <= variant.price)) {
      this.error.set('A compare-at price must be higher than the selling price.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.storeApi.updateProduct(this.product().id, {
      optionName,
      optionName2,
      variants,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.ui.success('Product options saved');
        this.saved.emit();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }

  protected clearOptions(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.storeApi.updateProduct(this.product().id, { variants: [] }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.ui.success('Product options removed');
        this.saved.emit();
      },
      error: (err: ApiError) => this.error.set(userError(err)),
    });
  }
}
