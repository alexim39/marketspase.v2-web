import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { ContactsMobileFacade } from './contacts-mobile.facade';

/** Mobile prospect-book overview: health, queue preview and shortcuts. */
@Component({
  selector: 'async-contacts-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './contacts-overview.component.html',
  styleUrls: ['./contacts-overview.component.scss'],
})
export class ContactsOverviewComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsMobileFacade);
}
