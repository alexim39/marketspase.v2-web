import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { ContactsMobileFacade } from './contacts-mobile.facade';

/** Mobile pipeline breakdown and coaching focus. */
@Component({
  selector: 'async-contacts-pipeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './contacts-pipeline.component.html',
  styleUrls: ['./contacts-pipeline.component.scss'],
})
export class ContactsPipelineComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsMobileFacade);
}
