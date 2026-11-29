import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { PartnerInterface } from '../../../../../_common/services/partner.service';
import { publicLeadPageUrl } from '../../../../../core/store/public-links';
import { copyText, messageWithLink, openWhatsApp } from '../content-actions';
import {
  ALL_PLATFORMS,
  ALL_THEMES,
  LIBRARY_PLATFORMS,
  TEXT_TEMPLATES,
  TEXT_THEMES,
  TextTemplate,
} from '../library-content';
import { TextPreviewDialogComponent } from '../text-preview-dialog.component';

const PAGE_SIZE = 24;

const shuffled = (): TextTemplate[] => {
  const list = [...TEXT_TEMPLATES];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

/**
 * Message library: filter by theme and platform, search the copy, then read,
 * copy or share any message with the partner's personal link attached.
 */
@Component({
  selector: 'async-text-download',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './text-download.component.html',
  styleUrls: ['./text-download.component.scss'],
})
export class TextDownloadComponent {
  readonly partner = input.required<PartnerInterface>();

  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly device = inject(DeviceService);

  protected readonly allThemes = ALL_THEMES;
  protected readonly allPlatforms = ALL_PLATFORMS;

  protected readonly query = signal('');
  protected readonly theme = signal(ALL_THEMES);
  protected readonly platform = signal(ALL_PLATFORMS);
  protected readonly filtersOpen = signal(false);
  protected readonly visibleCount = signal(PAGE_SIZE);
  protected readonly templates = signal<TextTemplate[]>(shuffled());

  protected readonly filteredTemplates = computed(() => this.filter(this.templates()));
  protected readonly visibleTemplates = computed(() =>
    this.filteredTemplates().slice(0, this.visibleCount()),
  );

  protected readonly themeOptions = computed(() =>
    TEXT_THEMES.map((value) => ({
      value,
      count: this.filter(this.templates(), true, false).filter((item) => item.theme === value).length,
    })),
  );
  protected readonly allThemeCount = computed(() =>
    this.themeOptions().reduce((total, option) => total + option.count, 0),
  );

  protected readonly platformOptions = computed(() =>
    LIBRARY_PLATFORMS.map((value) => ({
      value,
      count: this.filter(this.templates(), false, true).filter((item) => item.platforms.includes(value)).length,
    })),
  );

  protected readonly activeFilterCount = computed(
    () => (this.theme() === ALL_THEMES ? 0 : 1) + (this.platform() === ALL_PLATFORMS ? 0 : 1),
  );
  protected readonly hasFilters = computed(
    () => this.activeFilterCount() > 0 || !!this.query().trim(),
  );
  protected readonly resultSummary = computed(() => {
    const count = this.filteredTemplates().length;
    return `${count} ${count === 1 ? 'message' : 'messages'}`;
  });

  readonly partnerLink = computed(() => publicLeadPageUrl(String(this.partner()?.username ?? '')));

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.resetPage();
  }

  protected selectTheme(value: string): void {
    this.theme.set(this.theme() === value ? ALL_THEMES : value);
    this.resetPage();
  }

  protected selectPlatform(value: string): void {
    this.platform.set(this.platform() === value ? ALL_PLATFORMS : value);
    this.resetPage();
  }

  protected clearSearch(): void {
    this.query.set('');
    this.resetPage();
  }

  protected clearFilters(): void {
    this.theme.set(ALL_THEMES);
    this.platform.set(ALL_PLATFORMS);
    this.query.set('');
    this.filtersOpen.set(false);
    this.resetPage();
  }

  protected toggleFilters(): void {
    this.filtersOpen.update((open) => !open);
  }

  protected closeFilters(): void {
    this.filtersOpen.set(false);
  }

  protected loadMore(): void {
    this.visibleCount.update((count) => count + PAGE_SIZE);
  }

  protected reshuffle(): void {
    this.templates.set(shuffled());
    this.resetPage();
    this.notify('Fresh mix ready — new messages first.');
  }

  protected preview(template: TextTemplate): string {
    const text = template.description.replace(/\s+/g, ' ').trim();
    return text.length > 190 ? `${text.slice(0, 187)}…` : text;
  }

  protected platformsFor(template: TextTemplate): string[] {
    return template.platforms.slice(0, 3);
  }

  protected openPreview(template: TextTemplate): void {
    const mobile = this.device.isMobileView();
    this.dialog.open(TextPreviewDialogComponent, {
      data: {
        title: template.headline,
        theme: template.theme,
        description: template.description,
        platforms: template.platforms,
        link: this.partnerLink(),
      },
      panelClass: 'ms-content-dialog',
      ariaLabel: template.headline,
      width: mobile ? '100vw' : '760px',
      maxWidth: mobile ? '100vw' : '92vw',
      maxHeight: mobile ? '92dvh' : '86vh',
    });
  }

  protected async copyContent(template: TextTemplate): Promise<void> {
    const ok = await copyText(messageWithLink(template.description, this.partnerLink()));
    this.notify(ok ? 'Message and your link copied.' : 'Could not copy — please try again.');
  }

  protected shareOnWhatsApp(template: TextTemplate): void {
    openWhatsApp(messageWithLink(template.description, this.partnerLink()));
  }

  private filter(
    source: TextTemplate[],
    ignoreTheme = false,
    ignorePlatform = false,
  ): TextTemplate[] {
    const query = this.query().trim().toLowerCase();
    const theme = ignoreTheme ? ALL_THEMES : this.theme();
    const platform = ignorePlatform ? ALL_PLATFORMS : this.platform();

    return source.filter((item) => {
      if (theme !== ALL_THEMES && item.theme !== theme) return false;
      if (platform !== ALL_PLATFORMS && !item.platforms.includes(platform)) return false;
      if (!query) return true;
      return `${item.headline} ${item.theme} ${item.description}`.toLowerCase().includes(query);
    });
  }

  private resetPage(): void {
    this.visibleCount.set(PAGE_SIZE);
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
