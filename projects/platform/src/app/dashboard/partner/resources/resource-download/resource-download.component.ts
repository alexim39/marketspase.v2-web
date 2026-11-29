import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterModule } from '@angular/router';
import { HelpDialogComponent } from '../../../../_common/help-dialog.component';
import { PartnerInterface } from '../../../../_common/services/partner.service';
import { publicLeadPageUrl } from '../../../../core/store/public-links';
import { copyText } from './content-actions';
import {
  IMAGE_COUNT,
  PLATFORM_COUNT,
  TEXT_COUNT,
  TEXT_THEMES,
} from './library-content';
import { ImageDownloadComponent } from './image-download/image-download.component';
import { TextDownloadComponent } from './text-download/text-download.component';

type LibraryTab = 'texts' | 'images';

/**
 * Content library desktop workspace: a personal-link hero, a message/image
 * library, and a focused reading experience for every template.
 */
@Component({
  selector: 'async-resource-download',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule, TextDownloadComponent, ImageDownloadComponent],
  templateUrl: './resource-download.component.html',
  styleUrls: ['./resource-download.component.scss'],
})
export class ResourceDownloadComponent {
  readonly partner = input.required<PartnerInterface>();

  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly tab = signal<LibraryTab>('texts');
  protected readonly textCount = TEXT_COUNT;
  protected readonly imageCount = IMAGE_COUNT;
  protected readonly themeCount = TEXT_THEMES.length;
  protected readonly platformCount = PLATFORM_COUNT;

  protected readonly partnerLink = computed(() =>
    publicLeadPageUrl(String(this.partner()?.username ?? '')),
  );

  protected setTab(tab: LibraryTab): void {
    this.tab.set(tab);
  }

  protected onTabKeydown(event: KeyboardEvent, current: LibraryTab): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next: LibraryTab = current === 'texts' ? 'images' : 'texts';
    this.tab.set(next);
    window.setTimeout(() => {
      document.getElementById(`library-tab-${next}`)?.focus();
    }, 0);
  }

  protected async copyLink(): Promise<void> {
    const ok = await copyText(this.partnerLink());
    this.snackBar.open(
      ok ? 'Your personal link is copied.' : 'Could not copy — please try again.',
      'Close',
      {
        duration: 2400,
        horizontalPosition: 'center',
        verticalPosition: 'bottom',
        panelClass: 'ms-snack',
      },
    );
  }

  protected showDescription(): void {
    this.dialog.open(HelpDialogComponent, {
      width: '520px',
      maxWidth: '92vw',
      data: {
        help: `
          <p><strong>Everything here is ready to share.</strong></p>
          <p>Use the message tab to search 400 field-tested posts, filter by theme or platform, and open any message to read it in full. Copy it or send it straight to WhatsApp — your personal lead link is added automatically.</p>
          <p>The images tab has 30 branded square images. Preview one, download it for a feed post or story, or copy the caption with your link.</p>
          <p>Tip: personalise the opening line before you post. The link stays yours, so every conversation comes back to your page.</p>
        `,
      },
    });
  }
}
