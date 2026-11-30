import { ChangeDetectionStrategy, Component, TemplateRef, inject, input, output } from '@angular/core';
import { MatBadgeModule } from '@angular/material/badge';
import { MatBottomSheet, MatBottomSheetModule, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterModule } from '@angular/router';
import { ThemeService } from '@marketspase/shared/core/ui/theme.service';
import { BrandLogoComponent } from '@marketspase/shared/ui/brand-logo/brand-logo.component';
import { PwaInstallService } from '../../../core/pwa/pwa-install.service';
import { NotificationStreamService } from '../../../core/notifications/notification-stream.service';
import { NotificationBellComponent } from '../../notifications/bell/notification-bell.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import type { PresenceStatus } from '../../../core/presence/presence.service';

/**
 * Native-style mobile command-centre app bar.
 *
 * Keeps search and notifications one tap away, and opens the create /
 * account actions as a native bottom sheet instead of a cramped menu.
 */
@Component({
  selector: 'async-mobile-dashboard-topbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BrandLogoComponent,
    MatBadgeModule,
    MatBottomSheetModule,
    MatIconModule,
    MatMenuModule,
    RouterModule,
    NotificationBellComponent,
    AvatarComponent,
  ],
  template: `
    <header class="ms-mobile-dashboard-topbar" role="banner">
      <div class="bar">
        <button type="button" class="icon-btn" (click)="menu.emit()" aria-label="Open navigation">
          <mat-icon aria-hidden="true">menu</mat-icon>
        </button>

        <a routerLink="/dashboard" class="brand" aria-label="MarketSpase dashboard">
          <async-brand-logo
            [variant]="theme() === 'light' ? 'full-dark' : 'full-white'"
            height="26px"
            alt=""
          />
        </a>

        <span class="spacer"></span>

        <button type="button" class="icon-btn" (click)="search.emit()" aria-label="Search">
          <mat-icon aria-hidden="true">search</mat-icon>
        </button>

        <button
          type="button"
          class="icon-btn"
          [matMenuTriggerFor]="notifMenu"
          (menuOpened)="stream.refresh()"
          [attr.aria-label]="stream.unreadCount() ? 'Notifications, ' + stream.unreadCount() + ' unread' : 'Notifications'"
        >
          <mat-icon
            aria-hidden="true"
            [matBadge]="stream.unreadCount()"
            [matBadgeHidden]="stream.unreadCount() === 0"
            matBadgeColor="warn"
            matBadgeDescription="unread notifications"
          >notifications</mat-icon>
        </button>

        @if (profileName()) {
          <a
            class="icon-btn profile-btn"
            [routerLink]="profileLink()"
            [attr.aria-label]="'Your profile' + (profileName() ? ': ' + profileName() : '')"
          >
            <async-avatar
              [photo]="profilePhoto()"
              [name]="profileName()"
              size="sm"
              [presence]="profilePresence()"
            />
          </a>
        }

        <button type="button" class="icon-btn more-btn" (click)="openMoreSheet(moreSheet)" aria-label="Quick actions">
          <mat-icon aria-hidden="true">more_vert</mat-icon>
        </button>
      </div>
    </header>

    <ng-template #moreSheet>
      <div class="ms-quick-sheet">
        <span class="ms-quick-grabber" aria-hidden="true"></span>

        <header class="ms-quick-head">
          <div class="ms-quick-head-copy">
            <span class="ms-quick-kicker">Quick actions</span>
            <h2>Get things moving</h2>
            <p>Everything you need, one tap away.</p>
          </div>
          <button type="button" class="ms-quick-close" (click)="closeMoreSheet()" aria-label="Close quick actions">
            <mat-icon aria-hidden="true">close</mat-icon>
          </button>
        </header>

        <div class="ms-quick-scroll">
          <section class="ms-quick-group" aria-labelledby="ms-quick-money">
            <p class="ms-quick-label" id="ms-quick-money">Money</p>
            <a class="ms-quick-row" routerLink="/dashboard/wallet/deposit" (click)="closeMoreSheet()">
              <span class="ms-quick-icon ms-quick-icon--money" aria-hidden="true"><mat-icon>add_card</mat-icon></span>
              <span class="ms-quick-copy"><strong>Deposit funds</strong><small>Add money to your wallet</small></span>
              <mat-icon class="ms-quick-arrow" aria-hidden="true">chevron_right</mat-icon>
            </a>
            <a class="ms-quick-row" routerLink="/dashboard/settings/billing" (click)="closeMoreSheet()">
              <span class="ms-quick-icon ms-quick-icon--money" aria-hidden="true"><mat-icon>account_balance</mat-icon></span>
              <span class="ms-quick-copy"><strong>Withdraw funds</strong><small>Move earnings to your bank</small></span>
              <mat-icon class="ms-quick-arrow" aria-hidden="true">chevron_right</mat-icon>
            </a>
          </section>

          <section class="ms-quick-group" aria-labelledby="ms-quick-grow">
            <p class="ms-quick-label" id="ms-quick-grow">Grow</p>
            <a class="ms-quick-row" routerLink="/dashboard/prospects/new" (click)="closeMoreSheet()">
              <span class="ms-quick-icon ms-quick-icon--grow" aria-hidden="true"><mat-icon>person_add</mat-icon></span>
              <span class="ms-quick-copy"><strong>Add prospect</strong><small>Start a new pipeline conversation</small></span>
              <mat-icon class="ms-quick-arrow" aria-hidden="true">chevron_right</mat-icon>
            </a>
            <a class="ms-quick-row" routerLink="/dashboard/campaigns" (click)="closeMoreSheet()">
              <span class="ms-quick-icon ms-quick-icon--grow" aria-hidden="true"><mat-icon>campaign</mat-icon></span>
              <span class="ms-quick-copy"><strong>Start campaign</strong><small>Promote a product or page</small></span>
              <mat-icon class="ms-quick-arrow" aria-hidden="true">chevron_right</mat-icon>
            </a>
          </section>

          <section class="ms-quick-group" aria-labelledby="ms-quick-connect">
            <p class="ms-quick-label" id="ms-quick-connect">Connect</p>
            <a class="ms-quick-row" routerLink="/dashboard/messages" (click)="closeMoreSheet()">
              <span class="ms-quick-icon ms-quick-icon--connect" aria-hidden="true"><mat-icon>forum</mat-icon></span>
              <span class="ms-quick-copy"><strong>Send message</strong><small>Reach a teammate or customer</small></span>
              <mat-icon class="ms-quick-arrow" aria-hidden="true">chevron_right</mat-icon>
            </a>
            <a class="ms-quick-row" routerLink="/dashboard/ora" (click)="closeMoreSheet()">
              <span class="ms-quick-icon ms-quick-icon--ora" aria-hidden="true"><mat-icon>smart_toy</mat-icon></span>
              <span class="ms-quick-copy"><strong>Ask Ora</strong><small>Get help with your next move</small></span>
              <mat-icon class="ms-quick-arrow" aria-hidden="true">chevron_right</mat-icon>
            </a>
          </section>
        </div>

        <footer class="ms-quick-utility">
          @if (install.canInstall()) {
            <button type="button" class="ms-quick-utility-row" (click)="installFromSheet()">
              <mat-icon aria-hidden="true">install_mobile</mat-icon>
              <span>Install app</span>
              <small>Add MarketSpase to your home screen</small>
            </button>
          }
          <button type="button" class="ms-quick-utility-row is-danger" (click)="signOutNow()">
            <mat-icon aria-hidden="true">logout</mat-icon>
            <span>Sign out</span>
          </button>
        </footer>
      </div>
    </ng-template>

    <mat-menu
      #notifMenu="matMenu"
      class="ms-mobile-notif-menu"
      backdropClass="ms-mobile-notif-backdrop"
      yPosition="below"
      [overlapTrigger]="false"
      [hasBackdrop]="true"
      aria-label="Notifications"
    >
      <async-notification-bell />
    </mat-menu>
  `,
  styles: [`
    :host {
      display: block;
      position: sticky;
      top: 0;
      z-index: 20;
    }

    .ms-mobile-dashboard-topbar {
      padding-top: var(--ms-safe-top);
      border-bottom: 1px solid var(--ms-line);
      background: color-mix(in srgb, var(--ms-surface) 92%, transparent);
      backdrop-filter: saturate(160%) blur(16px);
      color: var(--ms-text);
      box-sizing: border-box;
    }

    .bar {
      display: flex;
      align-items: center;
      gap: 2px;
      min-height: var(--ms-mobile-appbar-height);
      padding-right: calc(8px + var(--ms-safe-right));
      padding-left: calc(8px + var(--ms-safe-left));
    }

    .brand {
      display: inline-flex;
      align-items: center;
      min-height: var(--ms-touch-target);
      margin: 0 6px;
      text-decoration: none;
      flex: none;
    }

    .spacer { flex: 1; }

    .icon-btn {
      display: inline-grid;
      width: var(--ms-touch-target);
      height: var(--ms-touch-target);
      flex: none;
      place-items: center;
      padding: 0;
      border: 0;
      border-radius: var(--ms-radius-md);
      background: transparent;
      color: var(--ms-text);
      cursor: pointer;
    }

    .icon-btn:hover,
    .icon-btn:focus-visible {
      background: var(--ms-primary-soft);
      color: var(--ms-primary-strong);
    }

    .icon-btn mat-icon {
      font-size: 23px;
      width: 23px;
      height: 23px;
    }

    .more-btn { color: var(--ms-primary-strong); }

    .profile-btn {
      text-decoration: none;
    }

    .profile-btn async-avatar {
      font-size: 0.94rem;
    }

    @media (max-width: 359.98px) {
      .brand { display: none; }
    }
  `],
})
export class MobileDashboardTopbarComponent {
  protected readonly stream = inject(NotificationStreamService);
  protected readonly install = inject(PwaInstallService);
  protected readonly theme = inject(ThemeService).theme;
  private readonly bottomSheet = inject(MatBottomSheet);

  private moreSheetRef: MatBottomSheetRef<unknown> | null = null;

  readonly profilePhoto = input<string | null>(null);
  readonly profileName = input('');
  readonly profilePresence = input<PresenceStatus>('online');
  readonly profileLink = input('/dashboard/settings/profiles');

  readonly menu = output<void>();
  readonly search = output<void>();
  readonly signOut = output<void>();

  protected openMoreSheet(template: TemplateRef<unknown>): void {
    this.moreSheetRef = this.bottomSheet.open(template, {
      panelClass: 'ms-more-sheet',
      backdropClass: 'ms-more-sheet-backdrop',
      ariaLabel: 'Quick actions',
      autoFocus: 'first-heading',
    });
  }

  protected closeMoreSheet(): void {
    this.moreSheetRef?.dismiss();
    this.moreSheetRef = null;
  }

  protected installFromSheet(): void {
    this.closeMoreSheet();
    void this.install.promptInstall();
  }

  protected signOutNow(): void {
    this.closeMoreSheet();
    this.signOut.emit();
  }
}
