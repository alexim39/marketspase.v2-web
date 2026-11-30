import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { InstallAppComponent } from '../../../../core/pwa/install-app.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { MoreFacade } from '../state/more.facade';

/** Native mobile one-stop account, insight and support centre. */
@Component({
  selector: 'async-more-hub-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, InstallAppComponent, MatIconModule, MatMenuModule, MobilePageShellComponent, RouterModule],
  templateUrl: './more-hub.component.html',
  styleUrls: ['./more-hub.component.scss'],
})
export class MoreHubMobileComponent {
  protected readonly facade = inject(MoreFacade);
}
