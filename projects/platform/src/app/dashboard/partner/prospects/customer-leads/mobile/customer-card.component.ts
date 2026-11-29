import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { StoreCustomerLead } from '../../../../../core/store/store.models';
import { CustomerLeadsFacade } from '../state/customer-leads.facade';

/** One compact customer row for the mobile customer book. */
@Component({
  selector: 'async-customer-card-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatIconModule],
  templateUrl: './customer-card.component.html',
  styleUrls: ['./customer-card.component.scss'],
})
export class CustomerCardMobileComponent {
  readonly row = input.required<StoreCustomerLead>();
  readonly opened = output<StoreCustomerLead>();
  protected readonly facade = inject(CustomerLeadsFacade);
}
