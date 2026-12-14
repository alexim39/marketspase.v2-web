import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MyStoreFacade } from '../state/my-store.facade';

/** Mobile store overview: performance, shortcuts and setup. */
@Component({
  selector: 'async-store-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './store-overview.component.html',
  styleUrls: ['./store-overview.component.scss'],
})
export class StoreOverviewComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly store = this.facade.store;
  protected readonly counts = this.facade.counts;
  protected readonly products = this.facade.products;
  protected readonly analytics = this.facade.analytics;
  protected readonly readiness = this.facade.readiness;
  protected readonly checks = this.facade.readinessChecks;
  protected readonly saving = this.facade.saving;

  protected setTab(tab: Parameters<MyStoreFacade['setTab']>[0]): void { this.facade.setTab(tab); }
  protected publishStore(): void { this.facade.publishStore(); }
  protected setStoreStatus(status: 'draft' | 'published'): void { this.facade.setStoreStatus(status); }
}
