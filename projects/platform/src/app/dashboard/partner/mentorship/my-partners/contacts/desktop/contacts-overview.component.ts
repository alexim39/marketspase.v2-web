import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { ContactsDesktopFacade } from './contacts-desktop.facade';

/** Desktop overview: pipeline health, live queue and coaching shortcuts. */
@Component({
  selector: 'async-contacts-overview-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './contacts-overview.component.html',
  styleUrls: ['./contacts-overview.component.scss'],
})
export class ContactsOverviewDesktopComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsDesktopFacade);
}
