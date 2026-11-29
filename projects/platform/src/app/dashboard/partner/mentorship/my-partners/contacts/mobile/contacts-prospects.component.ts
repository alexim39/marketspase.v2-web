import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { ContactsMobileFacade } from './contacts-mobile.facade';

/** Mobile prospect queue with native search, filters, selection and paging. */
@Component({
  selector: 'async-contacts-prospects',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, PageSkeletonComponent],
  templateUrl: './contacts-prospects.component.html',
  styleUrls: ['./contacts-prospects.component.scss'],
})
export class ContactsProspectsComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsMobileFacade);
}
