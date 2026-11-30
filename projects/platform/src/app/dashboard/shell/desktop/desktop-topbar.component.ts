import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterModule } from '@angular/router';
import { PwaInstallService } from '../../../core/pwa/pwa-install.service';
import { NotificationStreamService } from '../../../core/notifications/notification-stream.service';
import { NotificationBellComponent } from '../../notifications/bell/notification-bell.component';
import { AvatarComponent } from '../../../_common/avatar.component';
import type { PresenceStatus } from '../../../core/presence/presence.service';

/**
 * Desktop command-centre topbar. Preserved from the original shell so the
 * desktop rendering stays pixel-identical while the mobile bar is independent.
 */
@Component({
  selector: 'async-desktop-dashboard-topbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatBadgeModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatToolbarModule,
    RouterModule,
    NotificationBellComponent,
    AvatarComponent,
  ],
  template: `
    <mat-toolbar class="ms-topbar" role="banner">
      <span class="ms-page-title">{{ pageTitle() }}</span>
      <span class="ms-spacer"></span>

      <div class="ms-top-actions">
        <button mat-icon-button (click)="search.emit()" title="Search (Ctrl+K)" aria-label="Search">
          <mat-icon aria-hidden="true">search</mat-icon>
        </button>

        <button mat-icon-button class="ms-create-trigger" [matMenuTriggerFor]="createMenu" title="Create" aria-label="Create">
          <mat-icon aria-hidden="true">add</mat-icon>
        </button>

        @if (isAdmin()) {
          <a mat-icon-button [href]="adminUrl()" target="_blank" rel="noopener" title="Admin console" aria-label="Open the admin console">
            <mat-icon aria-hidden="true">admin_panel_settings</mat-icon>
          </a>
        }

        @if (install.canInstall()) {
          <button mat-icon-button (click)="installApp()" title="Install MarketSpase app" aria-label="Install MarketSpase app">
            <mat-icon aria-hidden="true">install_mobile</mat-icon>
          </button>
        }

        <button mat-icon-button [matMenuTriggerFor]="notifMenu" (menuOpened)="stream.refresh()" title="Notifications" [attr.aria-label]="stream.unreadCount() ? 'Notifications, ' + stream.unreadCount() + ' unread' : 'Notifications'">
          <mat-icon aria-hidden="false" [attr.aria-label]="stream.unreadCount() ? 'Notifications, ' + stream.unreadCount() + ' unread' : 'Notifications'" [matBadge]="stream.unreadCount()" [matBadgeHidden]="stream.unreadCount() === 0" matBadgeColor="warn" matBadgeDescription="unread notifications">notifications</mat-icon>
        </button>

        @if (profileName()) {
          <a
            class="ms-profile-link"
            [routerLink]="profileLink()"
            [attr.aria-label]="'Your profile' + (profileName() ? ': ' + profileName() : '')"
            [title]="'Your profile' + (profileName() ? ' — ' + profileName() : '')"
          >
            <async-avatar
              [photo]="profilePhoto()"
              [name]="profileName()"
              size="sm"
              [presence]="profilePresence()"
            />
          </a>
        }

        <button mat-icon-button (click)="signOut.emit()" title="Sign out" aria-label="Sign out">
          <mat-icon aria-hidden="true">power_settings_circle</mat-icon>
        </button>
      </div>
    </mat-toolbar>

    <mat-menu #createMenu="matMenu" class="ms-create-menu" yPosition="below" [overlapTrigger]="false" aria-label="Quick actions">
      <header class="ms-create-head">
        <span class="ms-create-kicker">Quick actions</span>
        <h2>Create &amp; connect</h2>
        <p>Start something new without leaving this page.</p>
      </header>

      <div class="ms-create-body">
        <p class="ms-create-section">Money</p>
        <a mat-menu-item class="ms-create-item" routerLink="/dashboard/wallet/deposit">
          <span class="ms-create-inner">
            <span class="ms-create-icon ms-create-icon--money" aria-hidden="true"><mat-icon>add_card</mat-icon></span>
            <span class="ms-create-copy"><strong>Deposit funds</strong><small>Add money to your wallet</small></span>
            <mat-icon class="ms-create-arrow" aria-hidden="true">arrow_forward</mat-icon>
          </span>
        </a>
        <a mat-menu-item class="ms-create-item" routerLink="/dashboard/settings/billing">
          <span class="ms-create-inner">
            <span class="ms-create-icon ms-create-icon--money" aria-hidden="true"><mat-icon>account_balance</mat-icon></span>
            <span class="ms-create-copy"><strong>Withdraw funds</strong><small>Move earnings to your bank</small></span>
            <mat-icon class="ms-create-arrow" aria-hidden="true">arrow_forward</mat-icon>
          </span>
        </a>

        <p class="ms-create-section">Grow</p>
        <a mat-menu-item class="ms-create-item" routerLink="/dashboard/prospects/new">
          <span class="ms-create-inner">
            <span class="ms-create-icon ms-create-icon--grow" aria-hidden="true"><mat-icon>person_add</mat-icon></span>
            <span class="ms-create-copy"><strong>Add prospect</strong><small>Start a new pipeline conversation</small></span>
            <mat-icon class="ms-create-arrow" aria-hidden="true">arrow_forward</mat-icon>
          </span>
        </a>
        <a mat-menu-item class="ms-create-item" routerLink="/dashboard/campaigns">
          <span class="ms-create-inner">
            <span class="ms-create-icon ms-create-icon--grow" aria-hidden="true"><mat-icon>campaign</mat-icon></span>
            <span class="ms-create-copy"><strong>Start campaign</strong><small>Promote a product or page</small></span>
            <mat-icon class="ms-create-arrow" aria-hidden="true">arrow_forward</mat-icon>
          </span>
        </a>

        <p class="ms-create-section">Connect</p>
        <a mat-menu-item class="ms-create-item" routerLink="/dashboard/messages">
          <span class="ms-create-inner">
            <span class="ms-create-icon ms-create-icon--connect" aria-hidden="true"><mat-icon>forum</mat-icon></span>
            <span class="ms-create-copy"><strong>Send message</strong><small>Reach a teammate or customer</small></span>
            <mat-icon class="ms-create-arrow" aria-hidden="true">arrow_forward</mat-icon>
          </span>
        </a>
        <a mat-menu-item class="ms-create-item" routerLink="/dashboard/ora">
          <span class="ms-create-inner">
            <span class="ms-create-icon ms-create-icon--ora" aria-hidden="true"><mat-icon>smart_toy</mat-icon></span>
            <span class="ms-create-copy"><strong>Ask Ora</strong><small>Get help with your next move</small></span>
            <mat-icon class="ms-create-arrow" aria-hidden="true">arrow_forward</mat-icon>
          </span>
        </a>
      </div>
    </mat-menu>

    <mat-menu #notifMenu="matMenu" class="notif-menu-panel" yPosition="below" [overlapTrigger]="false" aria-label="Notifications">
      <async-notification-bell />
    </mat-menu>
  `,
  styles: [`
    :host { display: block; }

    .ms-topbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      gap: 8px;
      height: 64px;
      padding: 0 24px;
      background: color-mix(in srgb, var(--ms-surface) 88%, transparent);
      backdrop-filter: saturate(160%) blur(14px);
      color: var(--ms-text);
      border-bottom: 1px solid var(--ms-line);
    }

    .ms-page-title {
      font-size: 1.02em;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--ms-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .ms-spacer { flex: 1; }

    .ms-top-actions {
      display: flex;
      align-items: center;
      gap: 0.15em;
    }

    .ms-top-actions a { color: var(--ms-text); }

    .ms-create-trigger {
      background: var(--ms-primary-soft);
      color: var(--ms-primary-strong);
    }

    .ms-create-trigger:hover,
    .ms-create-trigger:focus-visible {
      background: var(--ms-primary);
      color: #fff;
    }

    .ms-profile-link {
      display: inline-flex;
      min-width: var(--ms-touch-target);
      min-height: var(--ms-touch-target);
      align-items: center;
      justify-content: center;
      margin: 0 2px;
      border-radius: var(--ms-radius-pill);
      text-decoration: none;
      transition: background 150ms ease;
    }

    .ms-profile-link:hover,
    .ms-profile-link:focus-visible {
      background: var(--ms-primary-soft);
    }

    .ms-profile-link async-avatar {
      font-size: 1rem;
    }
  `],
})
export class DesktopDashboardTopbarComponent {
  protected readonly stream = inject(NotificationStreamService);
  protected readonly install = inject(PwaInstallService);

  readonly pageTitle = input('Dashboard');
  readonly profilePhoto = input<string | null>(null);
  readonly profileName = input('');
  readonly profilePresence = input<PresenceStatus>('online');
  readonly profileLink = input('/dashboard/settings/profiles');
  readonly isAdmin = input(false);
  readonly adminUrl = input('');

  readonly search = output<void>();
  readonly signOut = output<void>();

  protected installApp(): void {
    void this.install.promptInstall();
  }
}
