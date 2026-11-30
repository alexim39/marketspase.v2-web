import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../../_common/avatar.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { WeeklyVideoPlayerComponent } from '../player/weekly-video-player.component';
import { WeeklyVideoFacade } from '../state/weekly-video.facade';

/** Desktop weekly briefing workspace. */
@Component({
  selector: 'async-weekly-video-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, MatIconModule, PageSkeletonComponent, RouterModule, WeeklyVideoPlayerComponent],
  templateUrl: './weekly-video.component.html',
  styleUrls: ['./weekly-video.component.scss'],
})
export class WeeklyVideoDesktopComponent implements OnInit {
  protected readonly facade = inject(WeeklyVideoFacade);

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }
}
