import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { MobileSegmentedTabsComponent, MobileTab } from '@marketspase/shared/ui/mobile-segmented-tabs/mobile-segmented-tabs.component';
import { HelpDialogComponent } from '../../../../../_common/help-dialog.component';
import { PartnerInterface } from '../../../../../_common/services/partner.service';
import { publicLeadPageUrl } from '../../../../../core/store/public-links';
import { copyText } from '../content-actions';
import { IMAGE_COUNT, TEXT_COUNT, TEXT_THEMES } from '../library-content';
import { ImageDownloadComponent } from '../image-download/image-download.component';
import { TextDownloadComponent } from '../text-download/text-download.component';

type LibraryTab = 'texts' | 'images';

/** Native mobile content library: link card, segmented tabs and touch-first library. */
@Component({
  selector: 'async-mobile-resource-library',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    MobilePageShellComponent,
    MobileSegmentedTabsComponent,
    RouterModule,
    TextDownloadComponent,
    ImageDownloadComponent,
  ],
  templateUrl: './resource-library.component.html',
  styleUrls: ['./resource-library.component.scss'],
})
export class MobileResourceLibraryComponent {
  readonly partner = input.required<PartnerInterface>();

  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly tab = signal<LibraryTab>('texts');
  protected readonly linkCopied = signal(false);
  protected readonly textCount = TEXT_COUNT;
  protected readonly imageCount = IMAGE_COUNT;
  protected readonly themeCount = TEXT_THEMES.length;

  protected readonly tabs: MobileTab[] = [
    { id: 'texts', label: 'Messages', icon: 'notes', badge: TEXT_COUNT },
    { id: 'images', label: 'Images', icon: 'image', badge: IMAGE_COUNT },
  ];

  protected readonly partnerLink = computed(() =>
    publicLeadPageUrl(String(this.partner()?.username ?? '')),
  );

  protected setTab(id: string): void {
    this.tab.set(id === 'images' ? 'images' : 'texts');
  }

  protected async copyLink(): Promise<void> {
    const ok = await copyText(this.partnerLink());
    if (!ok) {
      this.snackBar.open('Could not copy — please try again.', 'Close', {
        duration: 2400,
        horizontalPosition: 'center',
        verticalPosition: 'bottom',
        panelClass: 'ms-snack',
      });
      return;
    }
    this.linkCopied.set(true);
    this.snackBar.open('Your personal link is copied.', 'Close', {
      duration: 2200,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
      panelClass: 'ms-snack',
    });
    window.setTimeout(() => this.linkCopied.set(false), 1800);
  }

  protected showDescription(): void {
    this.dialog.open(HelpDialogComponent, {
      maxWidth: '94vw',
      data: {
        help: `
          <p><strong>Ready-to-share content, with your link built in.</strong></p>
          <p>Messages are grouped by theme. Tap Filters to narrow by theme or platform, then open any message to read it in full. Copy it or send it to WhatsApp — your personal lead link is added automatically.</p>
          <p>Images are branded 1080 × 1080 squares. Tap one to preview, download it for a feed or story, or copy the caption with your link.</p>
          <p>Personalise the first line before you post. Every share still points back to your page.</p>
        `,
      },
    });
  }
}
