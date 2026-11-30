import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterModule } from '@angular/router';
import { DeviceService } from '@marketspase/shared/core/ui/device.service';
import { NotificationStreamService } from '../../../core/notifications/notification-stream.service';
import { NotificationService } from '../../../core/notifications/notification.service';
import { StoredNotificationItem } from '../../../core/notifications/notification.models';
import { ApiError } from '../../../core/http/api-error';

/**
 * Notification dropdown — a native-style inbox surface for the topbar.
 *
 * The panel keeps the latest unread/derived updates live, adds relative time,
 * priority and category cues, and gives people the three actions they expect:
 * refresh, mark all read and jump into the full notification centre.
 */
@Component({
  selector: 'async-notification-bell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatMenuModule, RouterModule],
  template: `
    <div class="nb-panel" [class.nb-panel--mobile]="device.isMobileView()">
      <header class="nb-head">
        <div class="nb-head-copy">
          <span class="nb-kicker">
            <span class="nb-live"><span class="nb-live-dot" aria-hidden="true"></span>Live</span>
            <span class="nb-sep" aria-hidden="true">·</span>
            Inbox
          </span>
          <div class="nb-title-row">
            <h2>Notifications</h2>
            @if (stream.unreadCount() > 0) {
              <span class="nb-unread" role="status">{{ stream.unreadCount() }} new</span>
            }
          </div>
          <p>
            @if (stream.unreadCount() > 0) {
              You have {{ stream.unreadCount() }} unread {{ stream.unreadCount() === 1 ? 'update' : 'updates' }}
            } @else {
              You're all caught up
            }
          </p>
        </div>
        <div class="nb-head-actions">
          <button
            class="nb-icon-btn"
            type="button"
            (click)="$event.stopPropagation(); refresh()"
            [attr.aria-label]="refreshing() ? 'Refreshing notifications' : 'Refresh notifications'"
            [title]="refreshing() ? 'Refreshing…' : 'Refresh'"
          >
            <mat-icon [class.nb-spin]="refreshing()" aria-hidden="true">refresh</mat-icon>
          </button>
        </div>
      </header>

      @if (stream.latest().length > 0) {
        <div class="nb-list" aria-label="Latest notifications">
          @for (item of stream.latest(); track item.id) {
            <button
              mat-menu-item
              type="button"
              class="nb-item"
              [class.nb-item--urgent]="isUrgent(item)"
              (click)="openItem(item)"
            >
              <span class="nb-item-inner">
                <span class="nb-avatar" [class]="'nb-avatar nb-tone-' + tone(item)">
                  <mat-icon aria-hidden="true">{{ item.icon }}</mat-icon>
                  <span class="nb-item-dot" aria-hidden="true"></span>
                </span>
                <span class="nb-item-copy">
                  <span class="nb-item-top">
                    <strong>{{ item.title }}</strong>
                    <time [attr.datetime]="item.at">{{ relativeTime(item.at) }}</time>
                  </span>
                  @if (item.body) {
                    <span class="nb-item-body">{{ item.body }}</span>
                  }
                  <span class="nb-item-meta">
                    <span class="nb-tag">{{ item.tag }}</span>
                    @if (isUrgent(item)) {
                      <span class="nb-priority">
                        <span aria-hidden="true"></span>
                        {{ item.priority === 'critical' ? 'Action needed' : 'Priority' }}
                      </span>
                    }
                  </span>
                </span>
                @if (item.link) {
                  <mat-icon class="nb-chev" aria-hidden="true">chevron_right</mat-icon>
                }
              </span>
            </button>
          }
        </div>

        <footer class="nb-foot">
          <a mat-menu-item class="nb-centre" routerLink="/dashboard/notifications/center">
            <span class="nb-centre-inner">
              <span class="nb-foot-icon" aria-hidden="true"><mat-icon>inbox</mat-icon></span>
              <span class="nb-foot-copy">
                <strong>Open notification centre</strong>
                <small>Search, filter and manage your full inbox</small>
              </span>
              <span class="nb-chev-slot" aria-hidden="true"><mat-icon class="nb-chev">arrow_forward</mat-icon></span>
            </span>
          </a>
          <div class="nb-foot-row">
            <a mat-menu-item class="nb-foot-link" routerLink="/dashboard/notifications/preferences">
              <mat-icon aria-hidden="true">tune</mat-icon>
              <span>Settings</span>
            </a>
            <button class="nb-foot-link" type="button" (click)="$event.stopPropagation(); markAllRead()" [disabled]="marking()">
              <mat-icon aria-hidden="true">{{ marking() ? 'hourglass_top' : 'done_all' }}</mat-icon>
              <span>{{ marking() ? 'Marking…' : 'Mark all read' }}</span>
            </button>
          </div>
        </footer>
      } @else {
        <div class="nb-empty">
          <span class="nb-empty-icon" aria-hidden="true"><mat-icon>notifications_none</mat-icon></span>
          <strong>You're all caught up</strong>
          <p>New activity, reminders and commission updates will appear here as they happen.</p>
          <a mat-menu-item class="nb-centre" routerLink="/dashboard/notifications/center">
            <span class="nb-centre-inner">
              <span class="nb-foot-icon" aria-hidden="true"><mat-icon>inbox</mat-icon></span>
              <span class="nb-foot-copy">
                <strong>Open notification centre</strong>
                <small>Browse everything you've received</small>
              </span>
              <span class="nb-chev-slot" aria-hidden="true"><mat-icon class="nb-chev">arrow_forward</mat-icon></span>
            </span>
          </a>
          <a mat-menu-item class="nb-foot-link nb-empty-link" routerLink="/dashboard/notifications/preferences">
            <span class="nb-empty-link-inner">
              <mat-icon aria-hidden="true">tune</mat-icon>
              <span>Notification settings</span>
              <span class="nb-chev-slot" aria-hidden="true"><mat-icon class="nb-chev">chevron_right</mat-icon></span>
            </span>
          </a>
        </div>
      }

      @if (actionError(); as error) {
        <p class="nb-error" role="alert">{{ error }}</p>
      }
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; min-width: 0; }
    .nb-panel mat-icon { margin-right: 0 !important; }
    .nb-panel {
      display: flex;
      width: 100%;
      min-width: 0;
      max-height: min(690px, calc(100dvh - 88px));
      flex-direction: column;
      overflow: hidden;
      background: var(--ms-surface);
      color: var(--ms-text);
    }

    /* Header ------------------------------------------------------------ */
    .nb-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      flex: none;
      padding: 16px 16px 13px;
      background:
        radial-gradient(120% 150% at 100% 0%, var(--ms-primary-soft), transparent 58%),
        linear-gradient(180deg, var(--ms-surface-2), var(--ms-surface));
      border-bottom: 1px solid var(--ms-line);
    }
    .nb-head-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; }
    .nb-kicker { display: inline-flex; align-items: center; gap: 6px; color: var(--ms-text-muted); font-size: 0.625rem; font-weight: 800; letter-spacing: 0.13em; text-transform: uppercase; }
    .nb-sep { color: var(--ms-line-strong); }
    .nb-live { display: inline-flex; align-items: center; gap: 5px; color: var(--ms-primary-strong); }
    .nb-live-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--ms-success); box-shadow: 0 0 0 3px var(--ms-success-soft); animation: nb-pulse 2s ease-out infinite; }
    .nb-title-row { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
    .nb-head h2 { margin: 0; color: var(--ms-text); font-family: var(--ms-font-display); font-size: 1.18rem; font-weight: 800; letter-spacing: -0.03em; line-height: 1.15; }
    .nb-unread { display: inline-flex; min-height: 19px; align-items: center; padding: 0 7px; border-radius: 999px; background: var(--ms-primary-soft); color: var(--ms-primary-strong); font-size: 0.625rem; font-weight: 800; letter-spacing: 0.01em; white-space: nowrap; }
    .nb-head p { margin: 3px 0 0; color: var(--ms-text-muted); font-size: 0.75rem; line-height: 1.4; }
    .nb-head-actions { display: flex; align-items: center; gap: 6px; flex: none; padding-top: 2px; }
    .nb-icon-btn { display: grid; width: 36px; height: 36px; flex: none; place-items: center; padding: 0; border: 1px solid var(--ms-line); border-radius: 11px; background: var(--ms-surface); color: var(--ms-text-muted); cursor: pointer; transition: border-color 160ms ease, color 160ms ease, background 160ms ease; }
    .nb-icon-btn:hover { border-color: var(--ms-primary); background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .nb-icon-btn:focus-visible { outline: 2px solid var(--ms-primary); outline-offset: 2px; }
    .nb-icon-btn mat-icon { width: 17px; height: 17px; font-size: 17px; }
    .nb-spin { animation: nb-spin 0.9s linear infinite; }

    /* List -------------------------------------------------------------- */
    .nb-list {
      display: flex;
      flex: 1 1 auto;
      min-height: 0;
      max-height: 410px;
      flex-direction: column;
      gap: 2px;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 8px;
      scrollbar-width: thin;
    }
    .nb-item.mat-mdc-menu-item {
      display: flex;
      width: 100%;
      height: auto;
      min-height: 76px;
      align-items: stretch;
      box-sizing: border-box;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 12px;
      background: transparent;
      color: var(--ms-text);
      line-height: normal;
      white-space: normal;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .nb-item.mat-mdc-menu-item:hover { border-color: var(--ms-line); background: var(--ms-surface-2); }
    .nb-item.mat-mdc-menu-item:focus-visible { border-color: var(--ms-primary); background: var(--ms-primary-soft); outline: none; }
    .nb-item.mat-mdc-menu-item .mat-mdc-menu-item-text { display: block; width: 100%; min-width: 0; }
    .nb-item--urgent.mat-mdc-menu-item { border-color: color-mix(in srgb, var(--ms-error) 32%, var(--ms-line)); background: linear-gradient(100deg, var(--ms-error-soft), var(--ms-surface) 62%); }
    .nb-item--urgent.mat-mdc-menu-item:hover { border-color: color-mix(in srgb, var(--ms-error) 55%, var(--ms-line)); }
    .nb-item-inner { display: flex; width: 100%; box-sizing: border-box; align-items: flex-start; gap: 10px; padding: 11px 10px; }
    .nb-avatar { position: relative; display: grid; width: 37px; height: 37px; flex: none; place-items: center; border-radius: 11px; background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .nb-avatar mat-icon { width: 19px; height: 19px; font-size: 19px; }
    .nb-item-dot { position: absolute; top: -2px; right: -2px; width: 8px; height: 8px; border-radius: 50%; background: var(--ms-primary); box-shadow: 0 0 0 2px var(--ms-surface); }
    .nb-tone-action { background: var(--ms-error-soft); color: var(--ms-error); }
    .nb-tone-money { background: var(--ms-success-soft); color: var(--ms-success); }
    .nb-tone-account { background: var(--ms-info-soft); color: var(--ms-info); }
    .nb-tone-team { background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .nb-tone-system { background: var(--ms-surface-3); color: var(--ms-text-muted); }
    .nb-item-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
    .nb-item-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
    .nb-item-top strong { display: -webkit-box; overflow: hidden; color: var(--ms-text); font-size: 0.82rem; font-weight: 750; letter-spacing: -0.01em; line-height: 1.35; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    .nb-item-top time { flex: none; padding-top: 1px; color: var(--ms-text-muted); font-size: 0.6875rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .nb-item-body { display: -webkit-box; overflow: hidden; color: var(--ms-text-muted); font-size: 0.75rem; line-height: 1.45; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    .nb-item-meta { display: flex; align-items: center; gap: 6px; margin-top: 3px; }
    .nb-tag { display: inline-flex; align-items: center; padding: 1px 7px; border: 1px solid var(--ms-line); border-radius: 999px; background: var(--ms-surface); color: var(--ms-text-soft); font-size: 0.625rem; font-weight: 700; line-height: 1.5; }
    .nb-priority { display: inline-flex; align-items: center; gap: 4px; color: var(--ms-error); font-size: 0.625rem; font-weight: 800; letter-spacing: 0.01em; }
    .nb-priority span { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
    .nb-chev { width: 17px; height: 17px; flex: none; margin-top: 10px; color: var(--ms-text-muted); font-size: 17px; }

    /* Footer ------------------------------------------------------------ */
    .nb-foot { display: flex; flex: none; flex-direction: column; gap: 2px; padding: 8px; border-top: 1px solid var(--ms-line); background: var(--ms-surface-2); }
    .nb-centre.mat-mdc-menu-item { display: flex; width: 100%; height: auto; min-height: 58px; align-items: center; padding: 8px; border-radius: 10px; color: var(--ms-text); line-height: normal; }
    .nb-centre.mat-mdc-menu-item:hover { background: var(--ms-primary-soft); }
    .nb-centre-inner { display: flex; width: 100%; min-width: 0; box-sizing: border-box; align-items: center; gap: 10px; }
    .nb-foot-icon { display: grid; width: 32px; height: 32px; flex: none; place-items: center; border-radius: 9px; background: var(--ms-primary-soft); color: var(--ms-primary-strong); }
    .nb-foot-icon mat-icon { width: 17px; height: 17px; margin: 0 !important; font-size: 17px; }
    .nb-chev-slot { display: inline-flex; flex: none; align-items: center; justify-content: center; margin-left: auto; }
    .nb-chev-slot .nb-chev { margin: 0; }
    .nb-foot-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 1px; }
    .nb-foot-copy strong { color: var(--ms-text); font-size: 0.78rem; font-weight: 750; line-height: 1.3; }
    .nb-foot-copy small { color: var(--ms-text-muted); font-size: 0.66rem; line-height: 1.35; }
    .nb-centre.mat-mdc-menu-item .nb-chev { margin: 0 0 0 auto; color: var(--ms-primary-strong); }
    .nb-foot-row { display: flex; gap: 4px; }
    .nb-foot-link.mat-mdc-menu-item, .nb-foot-link { display: flex; flex: 1; height: 36px; min-height: 36px; align-items: center; justify-content: center; gap: 5px; padding: 0 8px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--ms-text-muted); font: inherit; font-size: 0.7rem; font-weight: 700; line-height: normal; cursor: pointer; }
    .nb-foot-link.mat-mdc-menu-item:hover, .nb-foot-link:hover { border-color: var(--ms-line); background: var(--ms-surface); color: var(--ms-primary-strong); }
    .nb-foot-link:disabled { opacity: 0.55; cursor: default; }
    .nb-foot-link mat-icon { width: 15px; height: 15px; color: currentColor; font-size: 15px; }
    .nb-foot-link.mat-mdc-menu-item .nb-chev { margin: 0 0 0 auto; }
    .nb-empty-link.mat-mdc-menu-item { justify-content: flex-start; }
    .nb-empty-link-inner { display: flex; width: 100%; min-width: 0; box-sizing: border-box; align-items: center; gap: 7px; }
    .nb-empty-link-inner > span:not(.nb-chev-slot) { flex: 1; }

    /* Empty ------------------------------------------------------------- */
    .nb-empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 26px 16px 16px; text-align: center; }
    .nb-empty-icon { display: grid; width: 56px; height: 56px; place-items: center; border-radius: 50%; background: radial-gradient(circle at 30% 25%, var(--ms-primary-soft), var(--ms-surface-3)); color: var(--ms-primary-strong); }
    .nb-empty-icon mat-icon { width: 26px; height: 26px; font-size: 26px; }
    .nb-empty > strong { color: var(--ms-text); font-size: 0.95rem; font-weight: 800; letter-spacing: -0.02em; }
    .nb-empty > p { max-width: 30em; margin: 0 0 6px; color: var(--ms-text-muted); font-size: 0.75rem; line-height: 1.5; }
    .nb-empty .nb-centre.mat-mdc-menu-item { width: 100%; border: 1px solid var(--ms-line); background: var(--ms-surface-2); text-align: left; }
    .nb-empty .nb-empty-link { width: 100%; justify-content: flex-start; margin-top: 2px; }
    .nb-empty-link .nb-chev { margin-left: auto; }

    .nb-error { flex: none; margin: 0; padding: 8px 12px; border-top: 1px solid var(--ms-line); background: var(--ms-error-soft); color: var(--ms-error); font-size: 0.7rem; line-height: 1.4; }

    /* Mobile ------------------------------------------------------------ */
    .nb-panel--mobile { max-height: calc(100dvh - 74px); }
    .nb-panel--mobile .nb-head { padding: 17px 16px 14px; }
    .nb-panel--mobile .nb-kicker { font-size: 0.66rem; }
    .nb-panel--mobile .nb-head h2 { font-size: 1.35rem; }
    .nb-panel--mobile .nb-head p { font-size: 0.8rem; }
    .nb-panel--mobile .nb-icon-btn { width: 40px; height: 40px; border-radius: 12px; }
    .nb-panel--mobile .nb-list { max-height: calc(100dvh - 330px); gap: 3px; padding: 8px; }
    .nb-panel--mobile .nb-item.mat-mdc-menu-item { min-height: 82px; border-radius: 13px; }
    .nb-panel--mobile .nb-item-inner { gap: 11px; padding: 12px 10px; }
    .nb-panel--mobile .nb-avatar { width: 40px; height: 40px; border-radius: 12px; }
    .nb-panel--mobile .nb-avatar mat-icon { width: 21px; height: 21px; font-size: 21px; }
    .nb-panel--mobile .nb-item-top strong { font-size: 0.875rem; }
    .nb-panel--mobile .nb-item-top time { font-size: 0.72rem; }
    .nb-panel--mobile .nb-item-body { font-size: 0.8rem; }
    .nb-panel--mobile .nb-foot { padding: 8px 10px calc(10px + var(--ms-safe-bottom)); }
    .nb-panel--mobile .nb-centre.mat-mdc-menu-item { height: 58px; min-height: 58px; }
    .nb-panel--mobile .nb-foot-copy strong { font-size: 0.82rem; }
    .nb-panel--mobile .nb-foot-copy small { font-size: 0.7rem; }
    .nb-panel--mobile .nb-foot-link.mat-mdc-menu-item, .nb-panel--mobile .nb-foot-link { height: 44px; min-height: 44px; font-size: 0.75rem; }

    @keyframes nb-pulse { 0% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.42); } 70% { box-shadow: 0 0 0 6px rgba(52, 211, 153, 0); } 100% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0); } }
    @keyframes nb-spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) {
      .nb-live-dot, .nb-spin { animation: none; }
    }
  `],
})
export class NotificationBellComponent {
  protected readonly stream = inject(NotificationStreamService);
  protected readonly device = inject(DeviceService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly marking = signal(false);
  protected readonly refreshing = signal(false);
  protected readonly actionError = signal<string | null>(null);

  protected openItem(item: StoredNotificationItem): void {
    this.actionError.set(null);
    if (item.origin === 'stored') {
      this.notifications
        .recordOpen(item.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => this.stream.refresh(),
          error: () => this.stream.refresh(),
        });
    }
    if (item.link) void this.router.navigateByUrl(item.link);
  }

  protected markAllRead(): void {
    if (this.marking()) return;
    this.marking.set(true);
    this.actionError.set(null);
    this.notifications
      .bulk('read-all')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.marking.set(false);
          this.stream.refresh();
        },
        error: (err: ApiError) => {
          this.marking.set(false);
          this.actionError.set(err?.message || 'Could not mark notifications as read.');
        },
      });
  }

  protected refresh(): void {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.stream.refresh();
    window.setTimeout(() => this.refreshing.set(false), 650);
  }

  protected tone(item: StoredNotificationItem): 'action' | 'money' | 'account' | 'team' | 'system' {
    const kind = String(item.kind || '').toLowerCase();
    if (['followup', 'prospect', 'pipeline', 'reminder', 'goal'].includes(kind)) return 'action';
    if (['commission', 'release', 'payment', 'wallet', 'bonus'].includes(kind)) return 'money';
    if (['kyc', 'account', 'security', 'verification'].includes(kind)) return 'account';
    if (['team', 'mention', 'community', 'network', 'message'].includes(kind)) return 'team';
    return 'system';
  }

  protected relativeTime(at: string): string {
    const then = new Date(at).getTime();
    if (!Number.isFinite(then)) return '';
    const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  protected isUrgent(item: StoredNotificationItem): boolean {
    return item.urgency || item.priority === 'critical' || item.priority === 'high';
  }
}
