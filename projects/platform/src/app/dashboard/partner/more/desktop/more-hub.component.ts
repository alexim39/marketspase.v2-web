import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { InstallAppComponent } from '../../../../core/pwa/install-app.component';
import { MoreFacade } from '../state/more.facade';

/** Desktop one-stop account, insight and support centre. */
@Component({
  selector: 'async-more-hub-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, InstallAppComponent, MatIconModule, RouterModule],
  templateUrl: './more-hub.component.html',
  styleUrls: ['./more-hub.component.scss'],
})
export class MoreHubDesktopComponent {
  protected readonly facade = inject(MoreFacade);
}
