import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ResaleProductInterface } from '../../monthly-purchase.service';
import { ResaleHubFacade } from '../state/resale-hub.facade';

/** Native resale stock card with partner pricing and margin. */
@Component({
  selector: 'async-resale-stock-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './resale-stock-card.component.html',
  styleUrls: ['./resale-stock-card.component.scss'],
})
export class ResaleStockCardComponent {
  private readonly facade = inject(ResaleHubFacade);

  readonly product = input.required<ResaleProductInterface>();
  readonly highlight = input(false);

  protected partnerPrice(product: ResaleProductInterface): number { return this.facade.partnerPrice(product); }
  protected retailOf(product: ResaleProductInterface): number { return this.facade.retailOf(product); }
  protected marginOf(product: ResaleProductInterface): number { return this.facade.marginOf(product); }
  protected marginPercent(product: ResaleProductInterface): number { return this.facade.marginPercent(product); }
  protected categoryOf(product: ResaleProductInterface): string { return this.facade.categoryOf(product); }
  protected imageOf(product: ResaleProductInterface): string { return this.facade.imageOf(product); }
  protected hasVideo(product: ResaleProductInterface): boolean { return this.facade.hasVideo(product); }
  protected summaryOf(product: ResaleProductInterface): string { return this.facade.summaryOf(product); }
  protected stockOf(product: ResaleProductInterface) { return this.facade.stockOf(product); }
  protected outOfStock(product: ResaleProductInterface): boolean { return this.facade.outOfStock(product); }
  protected quantityInCart(product: ResaleProductInterface): number { return this.facade.quantityInCart(product); }
  protected addToCart(product: ResaleProductInterface, event?: Event): void { this.facade.addToCart(product, event); }
  protected isPartnerProduct(product: ResaleProductInterface): boolean { return this.facade.isPartnerProduct(product); }
  protected addingToStore(): string | null { return this.facade.addingToStore(); }
  protected share(product: ResaleProductInterface): void { void this.facade.share(product); }
  protected hideBrokenImage(event: Event): void { this.facade.hideBrokenImage(event); }
}
