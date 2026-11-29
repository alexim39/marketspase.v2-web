import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ContactsWorkspaceContext } from '../contacts-workspace.context';
import { ContactsDesktopFacade } from './contacts-desktop.facade';

interface StageGuide {
  stage: string;
  caption: string;
  icon: string;
}

/** Desktop pipeline breakdown with actionable segment and stage shortcuts. */
@Component({
  selector: 'async-contacts-pipeline-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  templateUrl: './contacts-pipeline.component.html',
  styleUrls: ['./contacts-pipeline.component.scss'],
})
export class ContactsPipelineDesktopComponent {
  readonly context = input.required<ContactsWorkspaceContext>();
  protected readonly facade = inject(ContactsDesktopFacade);

  protected readonly stageGuides: StageGuide[] = [
    { stage: 'New Prospect', caption: 'First touch due', icon: 'fiber_new' },
    { stage: 'Contacted', caption: 'Conversation started', icon: 'call' },
    { stage: 'Engaged', caption: 'Interest is growing', icon: 'forum' },
    { stage: 'Interested', caption: 'Warm opportunity', icon: 'local_fire_department' },
    { stage: 'Closing', caption: 'Decision in progress', icon: 'handshake' },
    { stage: 'Member', caption: 'Joined the team', icon: 'verified' },
  ];

  protected filterStage(stage: string): void {
    this.facade.focusStage(stage);
  }

  protected focusAll(): void {
    this.facade.focusStage('');
  }
}
