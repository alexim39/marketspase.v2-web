import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MyStoreFacade } from '../state/my-store.facade';

/** Desktop settings editor with a live storefront preview. */
@Component({
  selector: 'async-store-settings-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './store-settings.component.html',
  styleUrls: ['./store-settings.component.scss'],
})
export class StoreSettingsDesktopComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly form = this.facade.form;
  protected readonly saving = this.facade.saving;
  protected readonly uploadingKind = this.facade.uploadingKind;
  protected readonly store = this.facade.store;
  protected readonly storeUrl = this.facade.storeUrl;
  protected readonly readiness = this.facade.readiness;

  protected setForm(field: Parameters<MyStoreFacade['setForm']>[0], value: unknown): void {
    this.facade.setForm(field, value);
  }

  protected setTab(tab: Parameters<MyStoreFacade['setTab']>[0]): void { this.facade.setTab(tab); }
  protected imageUrl(image: string): string { return this.facade.imageUrl(image); }
  protected uploadImage(event: Event, kind: 'logo' | 'banner'): void { this.facade.uploadImage(event, kind); }
  protected removeImage(kind: 'logo' | 'banner'): void { this.facade.removeImage(kind); }
  protected saveSettings(): void { this.facade.saveSettings(); }
  protected addDeliveryZone(): void { this.facade.addDeliveryZone(); }
  protected removeDeliveryZone(index: number): void { this.facade.removeDeliveryZone(index); }
  protected setDeliveryZone(index: number, field: 'states' | 'fee', value: unknown): void {
    this.facade.setDeliveryZone(index, field, value);
  }
  protected publishStore(): void { this.facade.publishStore(); }
  protected setStoreStatus(status: 'draft' | 'published'): void { this.facade.setStoreStatus(status); }

  protected statusLabel(): string {
    const status = this.store()?.status;
    if (this.store()?.paused) return 'Paused';
    if (status === 'published') return 'Live';
    if (status === 'suspended') return 'Suspended';
    return 'Draft';
  }

  protected statusClass(): string {
    const status = this.store()?.status;
    if (this.store()?.paused) return 'is-draft';
    if (status === 'published') return 'is-live';
    if (status === 'suspended') return 'is-suspended';
    return 'is-draft';
  }

  protected hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }
}
