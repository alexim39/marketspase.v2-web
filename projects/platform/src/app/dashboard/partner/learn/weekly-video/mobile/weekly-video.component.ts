import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { WeeklyVideoPlayerComponent } from '../player/weekly-video-player.component';
import { WeeklyVideoFacade } from '../state/weekly-video.facade';

/** Native mobile weekly briefing and reflection experience. */
@Component({
  selector: 'async-weekly-video-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarComponent,
    DatePipe,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
    WeeklyVideoPlayerComponent,
  ],
  templateUrl: './weekly-video.component.html',
  styleUrls: ['./weekly-video.component.scss'],
})
export class WeeklyVideoMobileComponent implements OnInit {
  protected readonly facade = inject(WeeklyVideoFacade);

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }
}
