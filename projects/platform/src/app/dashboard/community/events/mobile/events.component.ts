import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, ElementRef, HostListener, inject, OnInit, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { MobilePageShellComponent } from '@marketspase/shared/ui/mobile-page-shell/mobile-page-shell.component';
import { PageSkeletonComponent } from '@marketspase/shared/ui/page-skeleton/page-skeleton.component';
import { EventCardComponent } from '../card/event-card.component';
import { EventComposerFormComponent } from '../composer/event-composer.component';
import { CommunityEventsFacade } from '../state/events.facade';

/** Native mobile community events experience. */
@Component({
  selector: 'async-community-events-mobile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    EventCardComponent,
    EventComposerFormComponent,
    MatIconModule,
    MatMenuModule,
    MobilePageShellComponent,
    PageSkeletonComponent,
    RouterModule,
  ],
  templateUrl: './events.component.html',
  styleUrls: ['./events.component.scss'],
})
export class CommunityEventsMobileComponent implements OnInit {
  protected readonly facade = inject(CommunityEventsFacade);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('eventSheet');

  constructor() {
    effect(() => {
      if (!this.facade.composerOpen()) return;
      queueMicrotask(() => this.sheet()?.nativeElement.focus());
    });
  }

  ngOnInit(): void {
    this.facade.ensureLoaded();
  }

  @HostListener('document:keydown.escape')
  protected closeComposer(): void {
    if (this.facade.composerOpen()) this.facade.closeComposer();
  }
}
