import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { StoreCustomerLead } from '../../../../../core/store/store.models';
import { CustomerLeadsFacade } from '../state/customer-leads.facade';

/** One selectable customer row in the desktop customer book. */
@Component({
  selector: 'async-customer-row-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, MatIconModule],
  templateUrl: './customer-row.component.html',
  styleUrls: ['./customer-row.component.scss'],
})
export class CustomerRowDesktopComponent {
  readonly row = input.required<StoreCustomerLead>();
  readonly active = input(false);
  readonly selected = output<StoreCustomerLead>();
  protected readonly facade = inject(CustomerLeadsFacade);
}
