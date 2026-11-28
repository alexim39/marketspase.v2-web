import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ResaleHubFacade } from '../state/resale-hub.facade';
import { ResaleCalculatorComponent } from './resale-calculator.component';
import { ResaleStockCardComponent } from './resale-stock-card.component';

interface SortOption {
  key: string;
  label: string;
}

/**
 * Native mobile resale hub.
 *
 * Partner wholesale hero, margin calculator, searchable stock list and a
 * persistent resale cart. Desktop keeps its own layout.
 */
@Component({
  selector: 'async-resale-hub-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
    ResaleCalculatorComponent,
    ResaleStockCardComponent,
  ],
  templateUrl: './resale-hub.component.html',
  styleUrls: ['./resale-hub.component.scss'],
})
export class ResaleHubMobileComponent {
  private readonly facade = inject(ResaleHubFacade);

  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly products = this.facade.products;
  protected readonly query = this.facade.query;
  protected readonly category = this.facade.category;
  protected readonly sort = this.facade.sort;
  protected readonly highlightId = this.facade.highlightId;
  protected readonly cartCount = this.facade.cartCount;
  protected readonly cartTotal = this.facade.cartTotal;
  protected readonly isPartner = this.facade.isPartner;
  protected readonly kycReady = this.facade.kycReady;
  protected readonly categories = this.facade.categories;
  protected readonly visible = this.facade.visible;
  protected readonly topMarginPercent = this.facade.topMarginPercent;

  protected readonly sortOptions: SortOption[] = [
    { key: 'recommended', label: 'Recommended' },
    { key: 'margin', label: 'Biggest margin' },
    { key: 'price', label: 'Lowest partner price' },
  ];

  protected activeSortLabel(): string {
    return this.sortOptions.find((option) => option.key === this.sort())?.label ?? 'Recommended';
  }

  protected load(): void { this.facade.load(); }
  protected setQuery(value: string): void { this.facade.setQuery(value); }
  protected setCategory(key: string): void { this.facade.setCategory(key); }
  protected setSort(value: string): void { this.facade.setSort(value); }
  protected resetFilters(): void { this.facade.resetFilters(); }
  protected goToCheckout(): void { this.facade.goToCheckout(); }

  protected scrollToCatalog(): void {
    document.getElementById('resale-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected scrollToCalculator(): void {
    document.getElementById('resale-calculator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
