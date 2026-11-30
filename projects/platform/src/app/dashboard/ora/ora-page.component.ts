import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { OraPageBase } from './ora-page.base';
import { OraChatComponent } from './ora-chat.component';

/**
 * Desktop Ora command centre — conversation beside personal context, plan,
 * approvals and the Ora journey.
 */
@Component({
  selector: 'async-ora-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, OraChatComponent, RouterModule],
  templateUrl: './ora-page.component.html',
  styleUrls: ['./ora-page.component.scss'],
})
export class OraPageComponent extends OraPageBase {}
