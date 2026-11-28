import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MyStoreFacade } from '../state/my-store.facade';

/** Mobile store listings with inline retail pricing and publish controls. */
@Component({
  selector: 'async-store-listings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './store-listings.component.html',
  styleUrls: ['./store-listings.component.scss'],
})
export class StoreListingsComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly products = this.facade.products;
  protected readonly counts = this.facade.counts;
  protected readonly busyId = this.facade.busyId;

  protected priceFor(product: Parameters<MyStoreFacade['priceFor']>[0]): string {
    return this.facade.priceFor(product);
  }

  protected setPrice(id: string, value: unknown): void { this.facade.setPrice(id, value); }
  protected saveListing(product: Parameters<MyStoreFacade['saveListing']>[0]): void { this.facade.saveListing(product); }
  protected toggleListing(product: Parameters<MyStoreFacade['toggleListing']>[0]): void { this.facade.toggleListing(product); }
  protected statusLabel(status: string): string { return this.facade.statusLabel(status); }
  protected imageUrl(image: string): string { return this.facade.imageUrl(image); }
  protected setTab(tab: Parameters<MyStoreFacade['setTab']>[0]): void { this.facade.setTab(tab); }

  protected tone(status: string): string {
    if (status === 'published') return 'ok';
    if (status === 'paused') return 'warn';
    return 'neutral';
  }
}
