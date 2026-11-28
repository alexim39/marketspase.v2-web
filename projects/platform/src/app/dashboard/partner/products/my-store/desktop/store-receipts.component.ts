import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MyStoreFacade } from '../state/my-store.facade';

/** Desktop stock receipts workspace. */
@Component({
  selector: 'async-store-receipts-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, MatButtonModule, MatIconModule, RouterModule],
  templateUrl: './store-receipts.component.html',
  styleUrls: ['./store-receipts.component.scss'],
})
export class StoreReceiptsDesktopComponent {
  private readonly facade = inject(MyStoreFacade);

  protected readonly receipts = this.facade.receipts;
  protected readonly busyId = this.facade.busyId;

  protected readonly totals = computed(() => {
    const rows = this.receipts();
    let units = 0;
    let received = 0;
    for (const receipt of rows) {
      units += this.receiptUnits(receipt);
      if (receipt.receivedAt) received += 1;
    }
    return { total: rows.length, received, pending: rows.length - received, units };
  });

  protected receiptUnits(receipt: Parameters<MyStoreFacade['receiptUnits']>[0]): number {
    return this.facade.receiptUnits(receipt);
  }

  protected confirmReceipt(receipt: Parameters<MyStoreFacade['confirmReceipt']>[0]): void {
    this.facade.confirmReceipt(receipt);
  }
}
