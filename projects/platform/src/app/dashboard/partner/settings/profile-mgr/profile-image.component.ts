import { ChangeDetectionStrategy, Component, DestroyRef, Input, OnInit, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { PartnerInterface } from '../../../../_common/services/partner.service';
import { ProfilePhotoService } from '../../../../core/settings/profile-photo.service';
import { toApiError } from '../../../../core/http/api-error';

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * @title Profile photo uploader — Cloudinary-backed.
 *
 * Preview → validate (image, ≤5MB) → upload to `/v1/settings/*` → emit
 * the secure URL. The secret never leaves the server; the browser only
 * ever sees the public URL. The choose action is a styled button/dropzone,
 * not the browser's raw file input.
 */
@Component({
  selector: 'async-profile-picture-upload',
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule],
  template: `
    <div
      class="photo-uploader"
      [class.is-dragging]="dragging()"
      (dragover)="onDragOver($event)"
      (dragleave)="onDragLeave($event)"
      (drop)="onDrop($event)"
    >
      <span class="photo-preview" [class.has-photo]="preview()">
        @if (preview()) {
          <img [src]="preview()" alt="Profile picture preview" />
        } @else {
          <span class="photo-fallback" aria-hidden="true">{{ initial() }}</span>
        }
        <span class="camera-chip" aria-hidden="true"><mat-icon>photo_camera</mat-icon></span>
        @if (uploading()) {
          <span class="upload-overlay" aria-hidden="true"><span class="upload-spinner"></span></span>
        }
      </span>

      <div class="photo-copy">
        <strong>{{ selectedFile ? 'Ready to upload' : (partner?.profileImage ? 'Photo connected' : 'Add your profile photo') }}</strong>
        <p>JPG, PNG or WebP · max 5MB. A clear face helps teammates and prospects recognise you.</p>
        <p class="drop-hint">or drag and drop a photo here</p>
        @if (selectedFile) {
          <span class="file-name">{{ selectedFile.name }}</span>
        }

        <div class="photo-actions">
          <button class="choose-btn" type="button" (click)="fileInput.click()" [disabled]="uploading()">
            <mat-icon aria-hidden="true">upload</mat-icon>
            {{ selectedFile ? 'Choose another' : 'Choose photo' }}
          </button>
          @if (selectedFile) {
            <button class="save-btn" type="button" (click)="onUpload()" [disabled]="uploading()">
              {{ uploading() ? 'Saving…' : 'Save photo' }}
            </button>
            <button class="cancel-btn" type="button" (click)="clearSelection()" [disabled]="uploading()">Cancel</button>
          }
        </div>

        <input
          #fileInput
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          hidden
          (change)="onFileSelected($event)"
        />

        @if (uploading()) {
          <mat-progress-bar mode="indeterminate" aria-label="Uploading profile photo" />
        }
        @if (status(); as s) {
          <p class="status" [class.status--error]="isError()" role="status">{{ s }}</p>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; }
    .photo-uploader {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      justify-items: center;
      gap: 10px;
      padding: 16px;
      border: 1px dashed var(--ms-line);
      border-radius: 16px;
      background:
        radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--ms-primary) 11%, transparent), transparent 60%),
        var(--ms-canvas);
      text-align: center;
      transition: border-color 140ms ease, background 140ms ease;
    }
    .photo-uploader.is-dragging { border-color: var(--ms-primary); background: var(--ms-primary-soft); }
    .photo-preview { position: relative; display: grid; width: 100px; height: 100px; place-items: center; overflow: hidden; border: 2px solid var(--ms-line); border-radius: 50%; background: var(--ms-surface); box-shadow: 0 10px 24px rgba(9, 9, 11, 0.12); }
    .photo-preview.has-photo { border-color: var(--ms-primary); }
    .photo-preview img { width: 100%; height: 100%; object-fit: cover; }
    .photo-fallback { display: grid; width: 100%; height: 100%; place-items: center; background: var(--ms-ink); color: var(--ms-ink-text); font-family: var(--ms-font-display); font-size: 2.3rem; font-weight: 800; }
    .camera-chip { position: absolute; right: 3px; bottom: 3px; display: grid; width: 28px; height: 28px; place-items: center; border: 2px solid var(--ms-canvas); border-radius: 50%; background: var(--ms-primary); color: var(--ms-ink); }
    .camera-chip mat-icon { width: 15px; height: 15px; font-size: 15px; }
    .upload-overlay { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(9, 9, 11, 0.55); }
    .upload-spinner { width: 22px; height: 22px; border: 2px solid rgba(255, 255, 255, 0.35); border-top-color: #fff; border-radius: 50%; animation: photo-spin 720ms linear infinite; }
    .photo-copy { display: flex; width: 100%; min-width: 0; flex-direction: column; align-items: center; gap: 3px; }
    .photo-copy strong { font-size: 0.9rem; font-weight: 800; }
    .photo-copy p { max-width: 32em; margin: 0; color: var(--ms-text-muted); font-size: 0.72rem; line-height: 1.45; }
    .photo-copy .drop-hint { color: var(--ms-text-soft); font-size: 0.72rem; }
    .file-name { overflow: hidden; max-width: 100%; color: var(--ms-primary-strong); font-size: 0.72rem; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
    .photo-actions { display: flex; width: 100%; align-items: center; justify-content: center; gap: 5px; flex-wrap: wrap; margin-top: 4px; }
    .choose-btn, .save-btn, .cancel-btn { display: inline-flex; min-height: 42px; align-items: center; justify-content: center; gap: 5px; padding: 0 12px; border-radius: 11px; font: inherit; font-size: 0.74rem; font-weight: 750; cursor: pointer; }
    .choose-btn { width: 100%; max-width: 230px; border: 1px solid var(--ms-line); background: var(--ms-surface); color: var(--ms-text); box-shadow: var(--ms-shadow-sm); }
    .choose-btn:hover { border-color: var(--ms-primary); color: var(--ms-primary-strong); }
    .choose-btn mat-icon { width: 16px; height: 16px; font-size: 16px; color: var(--ms-primary-strong); }
    .save-btn { flex: 1 1 120px; border: 0; background: linear-gradient(135deg, var(--ms-primary), var(--ms-primary-strong)); color: var(--ms-ink); }
    .cancel-btn { flex: 1 1 80px; border: 1px solid var(--ms-line); background: var(--ms-surface); color: var(--ms-text-muted); }
    .choose-btn:disabled, .save-btn:disabled, .cancel-btn:disabled { cursor: not-allowed; opacity: 0.55; }
    .status { margin-top: 2px; font-size: 0.72rem; line-height: 1.4; color: var(--ms-success); }
    .status--error { color: var(--ms-error); }
    mat-progress-bar { width: 100%; margin-top: 2px; border-radius: 999px; }
    @keyframes photo-spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .upload-spinner { animation: none; } }
  `],
})
export class ProfilePictureUploadComponent implements OnInit {
  private readonly photos = inject(ProfilePhotoService);
  private readonly destroyRef = inject(DestroyRef);

  @Input() partner!: PartnerInterface;
  readonly uploaded = output<string>();

  protected readonly preview = signal<string | null>(null);
  protected readonly initial = signal('?');
  protected readonly uploading = signal(false);
  protected readonly dragging = signal(false);
  protected readonly status = signal<string | null>(null);
  protected readonly isError = signal(false);
  protected selectedFile: File | null = null;

  ngOnInit(): void {
    if (this.partner?.profileImage) this.preview.set(this.partner.profileImage);
    const name = `${this.partner?.name ?? ''} ${this.partner?.surname ?? ''}`.trim();
    this.initial.set(name ? name.charAt(0).toUpperCase() : '?');
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.acceptFile(input.files?.[0] ?? null);
    input.value = '';
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.uploading()) this.dragging.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (this.uploading()) return;
    this.acceptFile(event.dataTransfer?.files?.[0] ?? null);
  }

  protected clearSelection(): void {
    if (this.uploading()) return;
    this.selectedFile = null;
    this.status.set(null);
    this.isError.set(false);
    this.preview.set(this.partner?.profileImage ?? null);
  }

  protected onUpload(): void {
    if (!this.selectedFile || this.uploading()) return;
    this.uploading.set(true);
    this.status.set(null);
    this.isError.set(false);
    this.photos
      .upload(this.selectedFile)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.uploading.set(false);
          const url = res.data?.url;
          if (url) {
            this.preview.set(url);
            this.selectedFile = null;
            this.status.set('Photo updated successfully.');
            this.uploaded.emit(url);
          } else {
            this.status.set('Upload finished without a photo URL — please try again.');
            this.isError.set(true);
          }
        },
        error: (err: unknown) => {
          this.uploading.set(false);
          this.status.set(toApiError(err).message);
          this.isError.set(true);
        },
      });
  }

  private acceptFile(file: File | null): void {
    this.status.set(null);
    this.isError.set(false);
    if (!file) {
      this.selectedFile = null;
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.selectedFile = null;
      this.status.set('Please choose an image file (JPEG, PNG or WebP).');
      this.isError.set(true);
      return;
    }
    if (file.size > MAX_BYTES) {
      this.selectedFile = null;
      this.status.set('That image is over 5MB — please choose a smaller one.');
      this.isError.set(true);
      return;
    }
    this.selectedFile = file;
    const reader = new FileReader();
    reader.onload = () => this.preview.set(String(reader.result));
    reader.readAsDataURL(file);
  }
}
