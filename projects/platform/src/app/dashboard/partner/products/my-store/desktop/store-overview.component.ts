import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MyStoreFacade } from '../state/my-store.facade';

/** Desktop store overview: performance, live storefront preview and next actions. */
@Component({
  selector: 'async-store-overview-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DecimalPipe, MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './store-overview.component.html',
  styleUrls: ['./store-overview.component.scss'],
})
export class StoreOverviewDesktopComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly store = this.facade.store;
  protected readonly counts = this.facade.counts;
  protected readonly products = this.facade.products;
  protected readonly analytics = this.facade.analytics;
  protected readonly reviews = this.facade.reviews;
  protected readonly readiness = this.facade.readiness;
  protected readonly checks = this.facade.readinessChecks;
  protected readonly saving = this.facade.saving;
  protected readonly storeUrl = this.facade.storeUrl;

  protected setTab(tab: Parameters<MyStoreFacade['setTab']>[0]): void { this.facade.setTab(tab); }
  protected publishStore(): void { this.facade.publishStore(); }
  protected setStoreStatus(status: 'draft' | 'published'): void { this.facade.setStoreStatus(status); }
  protected copyStoreLink(): void { this.facade.copyStoreLink(); }
  protected imageUrl(image: string): string { return this.facade.imageUrl(image); }

  protected statusLabel(): string {
    const store = this.store();
    if (store?.paused) return 'Paused';
    const status = store?.status;
    if (status === 'published') return 'Live';
    if (status === 'suspended') return 'Suspended';
    return 'Draft';
  }

  protected statusClass(): string {
    const store = this.store();
    if (store?.paused) return 'is-draft';
    const status = store?.status;
    if (status === 'published') return 'is-live';
    if (status === 'suspended') return 'is-suspended';
    return 'is-draft';
  }

  protected hideBrokenImage(event: Event): void {
    const image = event.target as HTMLImageElement | null;
    if (image) image.style.display = 'none';
  }
}
