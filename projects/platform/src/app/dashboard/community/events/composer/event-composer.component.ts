import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { CommunityEventsFacade } from '../state/events.facade';

/** Shared create/edit form for community events. */
@Component({
  selector: 'async-event-composer-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, ReactiveFormsModule],
  templateUrl: './event-composer.component.html',
  styleUrls: ['./event-composer.component.scss'],
})
export class EventComposerFormComponent {
  protected readonly facade = inject(CommunityEventsFacade);
}
