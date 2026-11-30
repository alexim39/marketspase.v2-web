import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ThemeTogglerService, type DpThemeMode } from '../../../../_common/services/theme-toggler.service';

interface ThemeOption {
  value: DpThemeMode;
  label: string;
  description: string;
  icon: string;
}

/**
 * Appearance settings — the standard Light / Dark / System choice.
 * Lives under Settings instead of a toolbar shortcut; one preference for
 * every MarketSpase dashboard screen. Styled as a desktop appearance
 * workspace with live previews and an effective-theme summary.
 */
@Component({
  selector: 'async-appearance-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './appearance.component.html',
  styleUrls: ['./appearance.component.scss'],
})
export class AppearanceSettingsComponent {
  private readonly themes = inject(ThemeTogglerService);

  protected readonly mode = this.themes.mode;
  protected readonly effective = this.themes.theme;
  protected readonly options: ThemeOption[] = [
    { value: 'light', label: 'Light', description: 'Bright surfaces and crisp dark text for daytime work.', icon: 'light_mode' },
    { value: 'dark', label: 'Dark', description: 'Low-glare surfaces for night, focus and low-light rooms.', icon: 'dark_mode' },
    { value: 'system', label: 'System', description: 'Match this device’s appearance setting and switch automatically.', icon: 'brightness_auto' },
  ];

  protected readonly modeLabel = computed(() => this.options.find((option) => option.value === this.mode())?.label ?? 'System');
  protected readonly effectiveLabel = computed(() => this.effective() === 'dark' ? 'Dark' : 'Light');
  protected readonly currentIcon = computed(() => this.options.find((option) => option.value === this.mode())?.icon ?? 'brightness_auto');

  protected setMode(mode: DpThemeMode): void {
    this.themes.setMode(mode);
  }
}
