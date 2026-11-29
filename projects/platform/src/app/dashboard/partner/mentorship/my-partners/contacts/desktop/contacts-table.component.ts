import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { ContactsDesktopFacade } from './contacts-desktop.facade';

/** Desktop prospect table, selection affordances and pagination. */
@Component({
  selector: 'async-contacts-table-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCheckboxModule, MatIconModule],
  templateUrl: './contacts-table.component.html',
  styleUrls: ['./contacts-table.component.scss'],
})
export class ContactsTableDesktopComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsDesktopFacade);

  protected onPageSizeChange(event: Event): void {
    this.facade.setPageSize(Number((event.target as HTMLSelectElement).value));
  }
}
