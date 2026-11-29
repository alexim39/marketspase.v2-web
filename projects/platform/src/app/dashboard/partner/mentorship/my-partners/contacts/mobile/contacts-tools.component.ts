import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { ContactsMobileFacade } from './contacts-mobile.facade';

/** Mobile partner-prospect tools: bulk coaching, export and partner actions. */
@Component({
  selector: 'async-contacts-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  templateUrl: './contacts-tools.component.html',
  styleUrls: ['./contacts-tools.component.scss'],
})
export class ContactsToolsComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsMobileFacade);
}
