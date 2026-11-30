import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { EventCardComponent } from '../card/event-card.component';
import { EventComposerFormComponent } from '../composer/event-composer.component';
import { CommunityEventsFacade } from '../state/events.facade';

/** Desktop community events workspace. */
@Component({
  selector: 'async-community-events-desktop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, EventCardComponent, EventComposerFormComponent, MatIconModule, PageSkeletonComponent, RouterModule],
  templateUrl: './events.component.html',
  styleUrls: ['./events.component.scss'],
})
export class CommunityEventsDesktopComponent implements OnInit {
  protected readonly facade = inject(CommunityEventsFacade);

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  protected openComposer(): void {
    this.facade.openComposer();
    this.scrollToComposer();
  }

  protected showMine(): void {
    this.facade.setTab('mine');
    window.setTimeout(() => {
      document.querySelector('.events-main')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  }

  private scrollToComposer(): void {
    window.setTimeout(() => {
      document.getElementById('event-composer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }
}
