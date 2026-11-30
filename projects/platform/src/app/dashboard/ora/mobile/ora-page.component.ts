import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { OraPageBase } from '../ora-page.base';
import { OraChatComponent } from '../ora-chat.component';

type WorkspaceTab = 'plan' | 'approvals' | 'insights';

/** Native mobile Ora chat with a workspace sheet. */
@Component({
  selector: 'async-ora-page-mobile',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [MatIconModule, OraChatComponent, RouterModule],
  templateUrl: './ora-page.component.html',
  styleUrls: ['./ora-page.component.scss'],
})
export class OraPageMobileComponent extends OraPageBase {
  protected readonly workspaceOpen = signal(false);
  protected readonly workspaceTab = signal<WorkspaceTab>('plan');

  protected openWorkspace(tab: WorkspaceTab = 'plan'): void {
    this.workspaceTab.set(tab);
    this.workspaceOpen.set(true);
  }

  protected closeWorkspace(): void {
    this.workspaceOpen.set(false);
  }
}
