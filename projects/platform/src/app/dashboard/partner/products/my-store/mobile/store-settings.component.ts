import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MyStoreFacade } from '../state/my-store.facade';

/** Mobile store settings: brand media, identity, contacts, policies and automation. */
@Component({
  selector: 'async-store-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatIconModule, MatInputModule],
  templateUrl: './store-settings.component.html',
  styleUrls: ['./store-settings.component.scss'],
})
export class StoreSettingsComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly form = this.facade.form;
  protected readonly uploadingKind = this.facade.uploadingKind;
  protected readonly storeUrl = this.facade.storeUrl;

  protected setForm(field: Parameters<MyStoreFacade['setForm']>[0], value: unknown): void {
    this.facade.setForm(field, value);
  }

  protected imageUrl(image: string): string { return this.facade.imageUrl(image); }
  protected uploadImage(event: Event, kind: 'logo' | 'banner'): void { this.facade.uploadImage(event, kind); }
  protected removeImage(kind: 'logo' | 'banner'): void { this.facade.removeImage(kind); }
}
