import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { captionWithLink, copyText, downloadImageFile, openWhatsApp } from './content-actions';

export interface ImagePreviewData {
  title: string;
  imageUrl: string;
  platforms: string[];
  link: string;
}

/** Full-image viewer with download and caption actions. */
@Component({
  selector: 'async-image-preview-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <article class="preview">
      <header class="preview-head">
        <div class="preview-kicker">
          <span class="kicker">Branded image · 1080 × 1080</span>
          <span class="platforms">
            @for (platform of data.platforms; track platform) {
              <span>{{ platform }}</span>
            }
          </span>
        </div>
        <button type="button" class="close-btn" (click)="close()" aria-label="Close image preview">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </header>

      <div class="preview-scroll">
        <h2>{{ data.title }}</h2>
        <div class="image-stage">
          @if (!imageFailed()) {
            <img [src]="data.imageUrl" [alt]="data.title" (error)="imageFailed.set(true)" />
          } @else {
            <div class="image-fallback" role="img" [attr.aria-label]="data.title + ' image could not be loaded'">
              <mat-icon aria-hidden="true">broken_image</mat-icon>
              <span>Image preview unavailable</span>
            </div>
          }
        </div>

        <div class="link-box">
          <mat-icon aria-hidden="true">link</mat-icon>
          <span>{{ data.link }}</span>
          <button type="button" (click)="copyLink()">{{ linkCopied() ? 'Copied' : 'Copy' }}</button>
        </div>
        <p class="hint">
          <mat-icon aria-hidden="true">tips_and_updates</mat-icon>
          Add the caption with your link, or download the image and post it with your own words.
        </p>
      </div>

      <footer class="preview-actions">
        <button type="button" class="primary" (click)="download()" [disabled]="downloading()">
          <mat-icon aria-hidden="true">{{ downloading() ? 'hourglass_top' : 'file_download' }}</mat-icon>
          {{ downloading() ? 'Preparing…' : 'Download image' }}
        </button>
        <button type="button" class="ghost" (click)="copyCaption()">
          <mat-icon aria-hidden="true">{{ captionCopied() ? 'check' : 'content_copy' }}</mat-icon>
          {{ captionCopied() ? 'Copied!' : 'Copy caption' }}
        </button>
        <button type="button" class="whatsapp" (click)="shareCaption()">
          <mat-icon aria-hidden="true">chat</mat-icon>
          WhatsApp
        </button>
      </footer>
    </article>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .preview {
      display: flex;
      max-height: 88vh;
      min-height: 0;
      flex-direction: column;
      background: var(--ms-surface);
      color: var(--ms-text);
    }

    .preview-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      padding: 18px 22px 14px;
      border-bottom: 1px solid var(--ms-line);
    }
    .preview-kicker { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .kicker { color: var(--ms-primary-strong); font-size: 0.63rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; }
    .platforms { display: flex; flex-wrap: wrap; gap: 4px; }
    .platforms span { color: var(--ms-text-muted); font-size: 0.66rem; }
    .platforms span + span::before { content: '·'; margin-right: 4px; }

    .close-btn {
      display: inline-grid;
      width: 38px;
      height: 38px;
      flex: none;
      place-items: center;
      padding: 0;
      border: 1px solid var(--ms-line);
      border-radius: 10px;
      background: var(--ms-canvas);
      color: var(--ms-text-muted);
      cursor: pointer;
    }
    .close-btn mat-icon { width: 19px; height: 19px; font-size: 19px; }

    .preview-scroll {
      min-height: 0;
      overflow-y: auto;
      padding: 16px 22px 16px;
      overscroll-behavior: contain;
    }
    h2 {
      margin: 0 0 12px;
      color: var(--ms-text);
      font-family: var(--ms-font-display);
      font-size: clamp(1.1rem, 2.2vw, 1.35rem);
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.2;
    }

    .image-stage {
      display: grid;
      max-height: 48vh;
      overflow: hidden;
      place-items: center;
      border: 1px solid var(--ms-line);
      border-radius: 14px;
      background: var(--ms-canvas);
    }
    .image-stage img { display: block; max-width: 100%; max-height: 48vh; width: auto; height: auto; object-fit: contain; }
    .image-fallback {
      display: flex;
      min-height: 220px;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      gap: 8px;
      color: var(--ms-text-muted);
      font-size: 0.78rem;
    }
    .image-fallback mat-icon { width: 30px; height: 30px; font-size: 30px; }

    .link-box {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 14px;
      padding: 9px 10px;
      border: 1px dashed var(--ms-line-strong);
      border-radius: 10px;
      background: var(--ms-canvas);
      color: var(--ms-text-muted);
      font-size: 0.72rem;
    }
    .link-box mat-icon { width: 16px; height: 16px; flex: none; font-size: 16px; color: var(--ms-primary-strong); }
    .link-box span { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .link-box button {
      flex: none;
      padding: 5px 8px;
      border: 1px solid var(--ms-line);
      border-radius: 7px;
      background: var(--ms-surface);
      color: var(--ms-primary-strong);
      cursor: pointer;
      font: inherit;
      font-size: 0.68rem;
      font-weight: 750;
    }
    .hint {
      display: flex;
      align-items: flex-start;
      gap: 5px;
      margin: 9px 0 0;
      color: var(--ms-text-muted);
      font-size: 0.67rem;
      line-height: 1.5;
    }
    .hint mat-icon { width: 14px; height: 14px; flex: none; font-size: 14px; }

    .preview-actions {
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1fr);
      gap: 8px;
      padding: 14px 22px calc(16px + var(--ms-safe-bottom));
      border-top: 1px solid var(--ms-line);
      background: var(--ms-surface);
    }
    .primary,
    .whatsapp,
    .ghost {
      display: inline-flex;
      min-height: 44px;
      align-items: center;
      justify-content: center;
      gap: 5px;
      border-radius: 10px;
      cursor: pointer;
      font: inherit;
      font-size: 0.74rem;
      font-weight: 750;
      white-space: nowrap;
    }
    .primary { border: 1px solid var(--ms-primary); background: var(--ms-primary); color: var(--ms-ink); }
    .primary:disabled { cursor: progress; opacity: 0.8; }
    .whatsapp { border: 1px solid #25d366; background: #25d366; color: #062e16; }
    .ghost { border: 1px solid var(--ms-line); background: var(--ms-canvas); color: var(--ms-text); }
    .primary mat-icon, .whatsapp mat-icon, .ghost mat-icon { width: 16px; height: 16px; font-size: 16px; }

    button:focus-visible { outline: 2px solid var(--ms-primary); outline-offset: 2px; }

    @media (max-width: 599.98px) {
      .preview { max-height: 92dvh; }
      .preview-head { padding: 14px 16px 12px; }
      .preview-scroll { padding: 14px 16px; }
      .image-stage, .image-stage img { max-height: 44vh; }
      .preview-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 12px 16px calc(14px + var(--ms-safe-bottom)); gap: 6px; }
      .primary { grid-column: 1 / -1; }
      .whatsapp, .ghost { min-height: 42px; font-size: 0.7rem; }
    }
  `],
})
export class ImagePreviewDialogComponent {
  protected readonly data = inject<ImagePreviewData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ImagePreviewDialogComponent>);

  protected readonly imageFailed = signal(false);
  protected readonly downloading = signal(false);
  protected readonly captionCopied = signal(false);
  protected readonly linkCopied = signal(false);

  protected close(): void {
    this.dialogRef.close();
  }

  protected async download(): Promise<void> {
    if (this.downloading()) return;
    this.downloading.set(true);
    await downloadImageFile(this.data.imageUrl, this.data.title);
    this.downloading.set(false);
  }

  protected async copyCaption(): Promise<void> {
    const ok = await copyText(captionWithLink(this.data.title, this.data.link));
    if (!ok) return;
    this.captionCopied.set(true);
    window.setTimeout(() => this.captionCopied.set(false), 1800);
  }

  protected async copyLink(): Promise<void> {
    const ok = await copyText(this.data.link);
    if (!ok) return;
    this.linkCopied.set(true);
    window.setTimeout(() => this.linkCopied.set(false), 1800);
  }

  protected shareCaption(): void {
    openWhatsApp(captionWithLink(this.data.title, this.data.link));
  }
}
