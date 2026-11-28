import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ResaleHubFacade } from '../state/resale-hub.facade';

/** Native resale margin calculator. */
@Component({
  selector: 'async-resale-calculator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, MatButtonModule, MatIconModule],
  templateUrl: './resale-calculator.component.html',
  styleUrls: ['./resale-calculator.component.scss'],
})
export class ResaleCalculatorComponent {
  private readonly facade = inject(ResaleHubFacade);

  protected readonly products = this.facade.products;
  protected readonly calcProductId = this.facade.calcProductId;
  protected readonly calcRetail = this.facade.calcRetail;
  protected readonly calcQuantity = this.facade.calcQuantity;
  protected readonly calcProduct = this.facade.calcProduct;
  protected readonly calcProfit = this.facade.calcProfit;
  protected readonly calcMarginPercent = this.facade.calcMarginPercent;

  protected partnerPrice(product: Parameters<ResaleHubFacade['partnerPrice']>[0]): number {
    return this.facade.partnerPrice(product);
  }

  protected retailOf(product: Parameters<ResaleHubFacade['retailOf']>[0]): number {
    return this.facade.retailOf(product);
  }

  protected selectCalcProduct(id: string): void { this.facade.selectCalcProduct(id); }
  protected setCalcRetail(value: unknown): void { this.facade.setCalcRetail(value); }
  protected setCalcQuantity(value: unknown): void { this.facade.setCalcQuantity(value); }

  protected decrement(): void {
    this.facade.setCalcQuantity(Math.max(this.calcQuantity() - 1, 1));
  }

  protected increment(): void {
    this.facade.setCalcQuantity(this.calcQuantity() + 1);
  }

  protected useSuggested(): void {
    const product = this.calcProduct();
    if (product) this.facade.setCalcRetail(this.facade.retailOf(product));
  }
}
