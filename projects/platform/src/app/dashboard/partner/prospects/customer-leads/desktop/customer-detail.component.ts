import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { StoreCustomerLead } from '../../../../../core/store/store.models';
import { CustomerLeadsFacade } from '../state/customer-leads.facade';

/** Desktop customer inspector — value, retention, consent and private notes. */
@Component({
  selector: 'async-customer-detail-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, MatIconModule, RouterModule],
  templateUrl: './customer-detail.component.html',
  styleUrls: ['./customer-detail.component.scss'],
})
export class CustomerDetailDesktopComponent {
  protected readonly facade = inject(CustomerLeadsFacade);
  readonly closed = output<void>();

  protected recordOutreach(row: StoreCustomerLead, channel: 'whatsapp' | 'email' | 'call'): void {
    this.facade.recordOutreach(row, channel);
  }

  protected whatsapp(phone: string, name = '', message = ''): string {
    return this.facade.whatsapp(phone, name, message);
  }

  protected email(row: StoreCustomerLead, message = ''): string {
    return this.facade.email(row, message);
  }
}
