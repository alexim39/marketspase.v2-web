import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ThemeTogglerService, type DpThemeMode } from '../../../../../_common/services/theme-toggler.service';

interface ThemeOption {
  value: DpThemeMode;
  label: string;
  description: string;
  icon: string;
}

/** Native-style mobile appearance experience with live theme previews. */
@Component({
  selector: 'async-appearance-settings-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './appearance.component.html',
  styleUrls: ['./appearance.component.scss'],
})
export class AppearanceSettingsMobileComponent {
  private readonly themes = inject(ThemeTogglerService);

  protected readonly mode = this.themes.mode;
  protected readonly effective = this.themes.theme;
  protected readonly options: ThemeOption[] = [
    { value: 'light', label: 'Light', description: 'Bright surfaces and dark text for daytime.', icon: 'light_mode' },
    { value: 'dark', label: 'Dark', description: 'Soft, low-glare surfaces for night and focus.', icon: 'dark_mode' },
    { value: 'system', label: 'System', description: 'Follow your phone’s light or dark setting.', icon: 'brightness_auto' },
  ];

  protected readonly modeLabel = computed(() => this.options.find((option) => option.value === this.mode())?.label ?? 'System');
  protected readonly effectiveLabel = computed(() => this.effective() === 'dark' ? 'Dark' : 'Light');
  protected readonly currentIcon = computed(() => this.options.find((option) => option.value === this.mode())?.icon ?? 'brightness_auto');

  protected setMode(mode: DpThemeMode): void {
    this.themes.setMode(mode);
  }
}
