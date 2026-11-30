import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { RouterModule } from '@angular/router';
import { AvatarComponent } from '../../../../_common/avatar.component';
import { CommunityEvent, EventComment, RsvpStatus } from '../../../../core/events/event.models';
import { CommunityEventsFacade } from '../state/events.facade';

/** Shared social event card with RSVP, invite, discussion and attendance. */
@Component({
  selector: 'async-event-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, DatePipe, MatIconModule, MatMenuModule, MatSnackBarModule, RouterModule],
  templateUrl: './event-card.component.html',
  styleUrls: ['./event-card.component.scss'],
})
export class EventCardComponent {
  protected readonly facade = inject(CommunityEventsFacade);
  private readonly snack = inject(MatSnackBar);

  readonly event = input.required<CommunityEvent>();
  protected readonly expanded = signal(false);
  protected readonly bodyLong = computed(() => this.event().body.length > 240);

  protected rsvp(status: RsvpStatus): void {
    this.facade.rsvp(this.event(), status);
  }

  protected edit(): void {
    this.facade.startEdit(this.event());
    window.setTimeout(() => {
      document.getElementById('event-composer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  protected copyInvite(): void {
    this.copy(this.facade.inviteText(this.event()), 'Invite copied — paste it anywhere.');
  }

  protected copyLink(): void {
    this.copy(this.facade.personalLink(), 'Your invite link copied.');
  }

  protected whatsApp(): void {
    window.open(`https://wa.me/?text=${encodeURIComponent(this.facade.inviteText(this.event()))}`, '_blank', 'noopener');
  }

  protected facebook(): void {
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(this.facade.personalLink())}`,
      '_blank',
      'noopener',
    );
  }

  protected reply(comment: EventComment): void {
    this.facade.replyTo.set({ id: comment.id, name: comment.author?.name ?? 'teammate' });
  }

  protected sendComment(): void {
    this.facade.sendThreadComment(this.event());
  }

  private copy(text: string, message: string): void {
    navigator.clipboard.writeText(text).then(() => {
      this.snack.open(message, 'Close', { duration: 2500 });
    }).catch(() => {
      this.snack.open('Could not copy — long-press the text instead.', 'Close', { duration: 4000 });
    });
  }
}
