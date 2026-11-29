import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { CONTACT_STATUSES } from '../contacts.service';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { ContactsDesktopFacade } from './contacts-desktop.facade';

/** Desktop tools: bulk coaching, export, partner actions and privacy. */
@Component({
  selector: 'async-contacts-tools-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './contacts-tools.component.html',
  styleUrls: ['./contacts-tools.component.scss'],
})
export class ContactsToolsDesktopComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsDesktopFacade);
  protected readonly statuses = CONTACT_STATUSES;

  protected onBulkStatusChange(event: Event): void {
    this.facade.bulkStatus.set((event.target as HTMLSelectElement).value);
  }
}
