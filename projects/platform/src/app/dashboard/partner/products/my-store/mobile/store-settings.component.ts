import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MyStoreFacade } from '../state/my-store.facade';

/** Mobile store settings: brand media, identity, contacts, policies and automation. */
@Component({
  selector: 'async-store-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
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

  protected addDeliveryZone(): void { this.facade.addDeliveryZone(); }
  protected removeDeliveryZone(index: number): void { this.facade.removeDeliveryZone(index); }
  protected setDeliveryZone(index: number, field: 'states' | 'fee', value: unknown): void {
    this.facade.setDeliveryZone(index, field, value);
  }

  protected imageUrl(image: string): string { return this.facade.imageUrl(image); }
  protected uploadImage(event: Event, kind: 'logo' | 'banner'): void { this.facade.uploadImage(event, kind); }
  protected removeImage(kind: 'logo' | 'banner'): void { this.facade.removeImage(kind); }
}
