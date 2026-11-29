import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { PartnerInterface } from '../../../../../_common/services/partner.service';
import { publicLeadPageUrl } from '../../../../../core/store/public-links';
import { captionWithLink, copyText, downloadImageFile, openWhatsApp } from '../content-actions';
import { ALL_PLATFORMS, IMAGE_TEMPLATES, LIBRARY_PLATFORMS, ImageTemplate } from '../library-content';
import { ImagePreviewDialogComponent } from '../image-preview-dialog.component';

const shuffled = (): ImageTemplate[] => {
  const list = [...IMAGE_TEMPLATES];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

/** Branded image gallery with platform filters, preview and download. */
@Component({
  selector: 'async-image-download',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './image-download.component.html',
  styleUrls: ['./image-download.component.scss'],
})
export class ImageDownloadComponent {
  readonly partner = input.required<PartnerInterface>();

  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly device = inject(DeviceService);

  protected readonly allPlatforms = ALL_PLATFORMS;
  protected readonly query = signal('');
  protected readonly platform = signal(ALL_PLATFORMS);
  protected readonly images = signal<ImageTemplate[]>(shuffled());
  protected readonly failedImages = signal<ReadonlySet<string>>(new Set());

  protected readonly filteredImages = computed(() => {
    const query = this.query().trim().toLowerCase();
    const platform = this.platform();
    return this.images().filter((image) => {
      if (platform !== ALL_PLATFORMS && !image.platforms.includes(platform)) return false;
      if (!query) return true;
      return `${image.title} ${image.platforms.join(' ')}`.toLowerCase().includes(query);
    });
  });

  protected readonly platformOptions = computed(() => {
    const query = this.query().trim().toLowerCase();
    const base = query
      ? this.images().filter((image) => `${image.title} ${image.platforms.join(' ')}`.toLowerCase().includes(query))
      : this.images();
    return LIBRARY_PLATFORMS.map((value) => ({
      value,
      count: base.filter((image) => image.platforms.includes(value)).length,
    }));
  });

  protected readonly activeFilterCount = computed(() => (this.platform() === ALL_PLATFORMS ? 0 : 1));
  protected readonly hasFilters = computed(() => this.activeFilterCount() > 0 || !!this.query().trim());
  protected readonly allPlatformCount = computed(() => {
    const query = this.query().trim().toLowerCase();
    if (!query) return this.images().length;
    return this.images().filter((image) =>
      `${image.title} ${image.platforms.join(' ')}`.toLowerCase().includes(query),
    ).length;
  });
  protected readonly resultSummary = computed(() => {
    const count = this.filteredImages().length;
    return `${count} ${count === 1 ? 'image' : 'images'}`;
  });

  readonly partnerLink = computed(() => publicLeadPageUrl(String(this.partner()?.username ?? '')));

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected clearSearch(): void {
    this.query.set('');
  }

  protected selectPlatform(value: string): void {
    this.platform.set(this.platform() === value ? ALL_PLATFORMS : value);
  }

  protected clearFilters(): void {
    this.platform.set(ALL_PLATFORMS);
    this.query.set('');
  }

  protected reshuffle(): void {
    this.images.set(shuffled());
    this.notify('Fresh image mix ready.');
  }

  protected platformsFor(image: ImageTemplate): string[] {
    return image.platforms.slice(0, 3);
  }

  protected onImageError(url: string): void {
    this.failedImages.update((current) => {
      const next = new Set(current);
      next.add(url);
      return next;
    });
  }

  protected openPreview(image: ImageTemplate): void {
    const mobile = this.device.isMobileView();
    this.dialog.open(ImagePreviewDialogComponent, {
      data: {
        title: image.title,
        imageUrl: image.imageUrl,
        platforms: image.platforms,
        link: this.partnerLink(),
      },
      panelClass: 'ms-content-dialog',
      ariaLabel: image.title,
      width: mobile ? '100vw' : '760px',
      maxWidth: mobile ? '100vw' : '92vw',
      maxHeight: mobile ? '92dvh' : '88vh',
    });
  }

  protected async download(image: ImageTemplate): Promise<void> {
    const ok = await downloadImageFile(image.imageUrl, image.title);
    this.notify(ok ? 'Image download started.' : 'Opened the image in a new tab — save it from there.');
  }

  protected async copyCaption(image: ImageTemplate): Promise<void> {
    const ok = await copyText(captionWithLink(image.title, this.partnerLink()));
    this.notify(ok ? 'Caption and your link copied.' : 'Could not copy — please try again.');
  }

  protected shareCaption(image: ImageTemplate): void {
    openWhatsApp(captionWithLink(image.title, this.partnerLink()));
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'Close', {
      duration: 2600,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: 'ms-snack',
    });
  }
}
