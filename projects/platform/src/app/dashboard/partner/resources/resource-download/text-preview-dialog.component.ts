import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { copyText, messageWithLink, openWhatsApp } from './content-actions';

export interface TextPreviewData {
  title: string;
  theme: string;
  description: string;
  platforms: string[];
  link: string;
}

/**
 * Full-message reader. Renders as a centred dialog on desktop and as a
 * bottom-sheet-style dialog on phones (see `.ms-content-dialog`).
 */
@Component({
  selector: 'async-text-preview-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <article class="preview">
      <header class="preview-head">
        <div class="preview-kicker">
          <span class="theme-chip">{{ data.theme }}</span>
          <span class="platforms">
            @for (platform of data.platforms; track platform) {
              <span>{{ platform }}</span>
            }
          </span>
        </div>
        <button type="button" class="close-btn" (click)="close()" aria-label="Close preview">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </header>

      <div class="preview-scroll">
        <h2>{{ data.title }}</h2>
        <p class="message">{{ data.description }}</p>

        <div class="link-box">
          <mat-icon aria-hidden="true">link</mat-icon>
          <span>{{ data.link }}</span>
          <button type="button" (click)="copyLink()" [attr.aria-label]="linkCopied() ? 'Link copied' : 'Copy personal link'">
            {{ linkCopied() ? 'Copied' : 'Copy' }}
          </button>
        </div>
        <p class="hint">
          <mat-icon aria-hidden="true">auto_awesome</mat-icon>
          Your personal link is added automatically when you copy or share this message.
        </p>
      </div>

      <footer class="preview-actions">
        <button type="button" class="primary" (click)="copyMessage()">
          <mat-icon aria-hidden="true">{{ messageCopied() ? 'check' : 'content_copy' }}</mat-icon>
          {{ messageCopied() ? 'Copied!' : 'Copy message' }}
        </button>
        <button type="button" class="whatsapp" (click)="shareWhatsApp()">
          <mat-icon aria-hidden="true">chat</mat-icon>
          WhatsApp
        </button>
        <button type="button" class="ghost" (click)="copyLink()">
          <mat-icon aria-hidden="true">{{ linkCopied() ? 'check' : 'link' }}</mat-icon>
          {{ linkCopied() ? 'Copied!' : 'Copy link' }}
        </button>
      </footer>
    </article>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .preview {
      display: flex;
      max-height: 86vh;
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

    .preview-kicker { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; min-width: 0; }
    .theme-chip {
      display: inline-flex;
      align-items: center;
      padding: 4px 9px;
      border-radius: var(--ms-radius-pill);
      background: var(--ms-primary-soft);
      color: var(--ms-primary-strong);
      font-size: 0.66rem;
      font-weight: 750;
      white-space: nowrap;
    }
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
      padding: 20px 22px 18px;
      overscroll-behavior: contain;
    }

    h2 {
      margin: 0;
      color: var(--ms-text);
      font-family: var(--ms-font-display);
      font-size: clamp(1.2rem, 2.4vw, 1.45rem);
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.2;
    }

    .message {
      margin: 14px 0 0;
      color: var(--ms-text);
      font-size: 0.93rem;
      line-height: 1.72;
      white-space: pre-line;
    }

    .link-box {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 18px;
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
      margin: 10px 0 0;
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
      font-size: 0.76rem;
      font-weight: 750;
      white-space: nowrap;
    }
    .primary { border: 1px solid var(--ms-primary); background: var(--ms-primary); color: var(--ms-ink); }
    .whatsapp { border: 1px solid #25d366; background: #25d366; color: #062e16; }
    .ghost { border: 1px solid var(--ms-line); background: var(--ms-canvas); color: var(--ms-text); }
    .primary mat-icon, .whatsapp mat-icon, .ghost mat-icon { width: 16px; height: 16px; font-size: 16px; }

    button:focus-visible { outline: 2px solid var(--ms-primary); outline-offset: 2px; }

    @media (max-width: 599.98px) {
      .preview { max-height: 92dvh; }
      .preview-head { padding: 14px 16px 12px; }
      .preview-scroll { padding: 16px; }
      .preview-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 12px 16px calc(14px + var(--ms-safe-bottom)); gap: 6px; }
      .message { font-size: 0.9rem; }
      .primary { grid-column: 1 / -1; }
      .whatsapp, .ghost { min-height: 42px; font-size: 0.7rem; }
    }
  `],
})
export class TextPreviewDialogComponent {
  protected readonly data = inject<TextPreviewData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<TextPreviewDialogComponent>);

  protected readonly messageCopied = signal(false);
  protected readonly linkCopied = signal(false);

  protected close(): void {
    this.dialogRef.close();
  }

  protected async copyMessage(): Promise<void> {
    const ok = await copyText(messageWithLink(this.data.description, this.data.link));
    if (!ok) return;
    this.messageCopied.set(true);
    window.setTimeout(() => this.messageCopied.set(false), 1800);
  }

  protected async copyLink(): Promise<void> {
    const ok = await copyText(this.data.link);
    if (!ok) return;
    this.linkCopied.set(true);
    window.setTimeout(() => this.linkCopied.set(false), 1800);
  }

  protected shareWhatsApp(): void {
    openWhatsApp(messageWithLink(this.data.description, this.data.link));
  }
}
