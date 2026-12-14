import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { StoreCustomerLead } from '../../../../../core/store/store.models';
import { CustomerLeadsFacade, CustomerSegment } from '../state/customer-leads.facade';
import { CustomerDetailDesktopComponent } from './customer-detail.component';
import { CustomerRowDesktopComponent } from './customer-row.component';

/** Native desktop customer list with a live inspector. */
@Component({
  selector: 'async-customer-leads-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    CustomerDetailDesktopComponent,
    CustomerRowDesktopComponent,
    MatIconModule,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './customer-leads.component.html',
  styleUrls: ['./customer-leads.component.scss'],
})
export class CustomerLeadsDesktopComponent implements OnInit {
  protected readonly facade = inject(CustomerLeadsFacade);

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected load(): void {
    this.facade.load();
  }

  protected onSearch(value: string): void {
    this.facade.onSearch(value);
  }

  protected clearSearch(): void {
    this.facade.onSearch('');
  }

  protected onStatusChange(event: Event): void {
    this.facade.setStatus((event.target as HTMLSelectElement).value);
  }

  protected setSegment(value: CustomerSegment): void {
    this.facade.setSegment(value);
  }

  protected resetFilters(): void {
    this.facade.resetFilters();
  }

  protected prevPage(): void {
    this.facade.prevPage();
  }

  protected nextPage(): void {
    this.facade.nextPage();
  }

  protected select(row: StoreCustomerLead): void {
    this.facade.select(row);
  }

  protected closeDetail(): void {
    this.facade.selected.set(null);
  }

  protected exportCustomers(): void {
    if (typeof document === 'undefined') return;
    const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const rows = [
      ['Name', 'Phone', 'Email', 'City', 'State', 'Consent', 'Status', 'Paid orders', 'Checkouts', 'Lifetime value', 'Last order'],
      ...this.facade.rows().map((row) => [
        row.name,
        row.phone,
        row.email,
        row.city,
        row.state,
        row.consentToContact ? 'yes' : 'no',
        row.status,
        row.paidOrders,
        row.checkoutCount,
        row.totalSpent,
        row.lastPaidAt,
      ]),
    ];
    const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `store-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
