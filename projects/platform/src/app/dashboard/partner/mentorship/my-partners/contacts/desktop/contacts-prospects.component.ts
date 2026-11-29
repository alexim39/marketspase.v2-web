import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { CONTACT_STATUSES } from '../contacts.service';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { CONTACT_SORT_OPTIONS, ContactSortMode } from '../contacts-workspace.types';
import { ContactsDesktopFacade } from './contacts-desktop.facade';
import { ContactsTableDesktopComponent } from './contacts-table.component';

/** Desktop prospect book: filters, bulk coaching and the table workspace. */
@Component({
  selector: 'async-contacts-prospects-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ContactsTableDesktopComponent, MatIconModule, PageSkeletonComponent],
  templateUrl: './contacts-prospects.component.html',
  styleUrls: ['./contacts-prospects.component.scss'],
})
export class ContactsProspectsDesktopComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsDesktopFacade);
  protected readonly statuses = CONTACT_STATUSES;
  protected readonly sortOptions = CONTACT_SORT_OPTIONS;

  protected onStatusChange(event: Event): void {
    this.facade.setStatus((event.target as HTMLSelectElement).value);
  }

  protected onChannelChange(event: Event): void {
    this.facade.setChannel((event.target as HTMLSelectElement).value as 'all' | 'link' | 'other');
  }

  protected onSortChange(event: Event): void {
    this.facade.setSort((event.target as HTMLSelectElement).value as ContactSortMode);
  }

  protected onBulkStatusChange(event: Event): void {
    this.facade.bulkStatus.set((event.target as HTMLSelectElement).value);
  }
}
