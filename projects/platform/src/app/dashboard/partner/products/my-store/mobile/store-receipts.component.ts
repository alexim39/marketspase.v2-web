import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MyStoreFacade } from '../state/my-store.facade';

/** Mobile wholesale stock receipts and receipt confirmation. */
@Component({
  selector: 'async-store-receipts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './store-receipts.component.html',
  styleUrls: ['./store-receipts.component.scss'],
})
export class StoreReceiptsComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly receipts = this.facade.receipts;
  protected readonly counts = this.facade.counts;
  protected readonly busyId = this.facade.busyId;

  protected receiptUnits(receipt: Parameters<MyStoreFacade['receiptUnits']>[0]): number {
    return this.facade.receiptUnits(receipt);
  }

  protected confirmReceipt(receipt: Parameters<MyStoreFacade['confirmReceipt']>[0]): void {
    this.facade.confirmReceipt(receipt);
  }
}
