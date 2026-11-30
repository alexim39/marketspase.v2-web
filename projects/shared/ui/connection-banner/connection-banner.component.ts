import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { NetworkStatusService } from '@marketspase/shared/core/ui/network-status.service';

/**
 * Shared connectivity surface for platform, store and admin.
 *
 * Offline keeps cached content visible and names what still works. Slow shows
 * real request completion counts, not a fake spinner, and offers a lighter
 * path. Lite mode can be switched on or off at any time. The desktop surface
 * is a compact system card; handsets get a native full-width status banner.
 */
@Component({
  selector: 'async-connection-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  host: {
    '[class.net-banner-host--top]': "placement() === 'top'",
    '[class.net-banner-host--bottom]': "placement() === 'bottom'",
  },
  template: `
    @if (!network.online()) {
      <aside class="net-banner net-banner--offline" role="status" aria-live="polite">
        <span class="net-icon" aria-hidden="true"><mat-icon>cloud_off</mat-icon></span>
        <div class="net-copy">
          <span class="net-kicker"><span class="net-dot" aria-hidden="true"></span>Connection</span>
          <strong>You're offline</strong>
          <span>Cached pages stay on screen. Reading, browsing and opening saved records still work.</span>
          <small class="net-hint"><mat-icon aria-hidden="true">pause_circle</mat-icon>Paused until you reconnect: sending, payments, wallet changes and live updates.</small>
        </div>
        <div class="net-actions">
          <button type="button" class="net-btn net-btn--primary" (click)="network.retry()">
            <mat-icon aria-hidden="true">refresh</mat-icon>Retry now
          </button>
          <button type="button" class="net-btn" (click)="network.enableLiteMode()">
            <mat-icon aria-hidden="true">bolt</mat-icon>Use lite mode
          </button>
        </div>
      </aside>
    } @else if (network.slow()) {
      <aside class="net-banner net-banner--slow" role="status" aria-live="polite">
        <span class="net-icon" aria-hidden="true"><mat-icon>network_check</mat-icon></span>
        <div class="net-copy">
          <span class="net-kicker"><span class="net-dot" aria-hidden="true"></span>Network</span>
          <strong>Your connection is slow</strong>
          <span>Still working — you can keep using the page.</span>
          @if (network.totalRequests() > 0) {
            <span
              class="net-progress"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax="100"
              [attr.aria-valuenow]="network.progressPercent()"
              [attr.aria-label]="network.completedRequests() + ' of ' + network.totalRequests() + ' requests complete'"
            >
              <span [style.width.%]="network.progressPercent()"></span>
            </span>
            <small class="net-progress-label">{{ network.completedRequests() }} of {{ network.totalRequests() }} requests complete</small>
          }
        </div>
        <div class="net-actions">
          <button type="button" class="net-btn net-btn--primary" (click)="network.enableLiteMode()">
            <mat-icon aria-hidden="true">bolt</mat-icon>Lite mode
          </button>
          <button
            type="button"
            class="net-btn net-btn--icon"
            (click)="network.dismissSlow()"
            aria-label="Dismiss slow connection notice"
            title="Hide for 10 minutes"
          >
            <mat-icon aria-hidden="true">close</mat-icon>
          </button>
        </div>
      </aside>
    } @else if (network.cacheUsed()) {
      <aside class="net-banner net-banner--cache" role="status" aria-live="polite">
        <span class="net-icon" aria-hidden="true"><mat-icon>cloud_done</mat-icon></span>
        <div class="net-copy">
          <span class="net-kicker"><span class="net-dot" aria-hidden="true"></span>Saved copy</span>
          <strong>Showing saved content</strong>
          <span>This page is from your last successful load. Refresh to pull the latest changes.</span>
        </div>
        <div class="net-actions">
          <button type="button" class="net-btn net-btn--primary" (click)="network.retry()">
            <mat-icon aria-hidden="true">refresh</mat-icon>Refresh
          </button>
          <button type="button" class="net-btn" (click)="network.dismissCacheNotice()">Dismiss</button>
        </div>
      </aside>
    } @else if (network.liteMode()) {
      <aside class="net-banner net-banner--lite" role="status" aria-live="polite">
        <span class="net-icon" aria-hidden="true"><mat-icon>bolt</mat-icon></span>
        <div class="net-copy">
          <span class="net-kicker"><span class="net-dot" aria-hidden="true"></span>Data saver</span>
          <strong>Lite mode is on</strong>
          <span>Animations, heavy decoration and embedded media are reduced.</span>
        </div>
        <div class="net-actions">
          <button type="button" class="net-btn net-btn--primary" (click)="network.disableLiteMode()">
            <mat-icon aria-hidden="true">power_settings_new</mat-icon>Turn off
          </button>
        </div>
      </aside>
    }
  `,
  styles: [`
    :host { display: contents; }

    .net-banner {
      --net-tone: var(--ms-primary);
      --net-tone-soft: var(--ms-primary-soft);
      position: fixed;
      top: calc(env(safe-area-inset-top, 0px) + 76px);
      left: 50%;
      z-index: 1300;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      width: min(680px, calc(100vw - 32px));
      padding: 12px 14px;
      box-sizing: border-box;
      transform: translateX(-50%);
      border: 1px solid color-mix(in srgb, var(--net-tone) 26%, var(--ms-line));
      border-radius: 16px;
      background:
        radial-gradient(120% 180% at 0% 0%, color-mix(in srgb, var(--net-tone-soft) 60%, transparent), transparent 44%),
        color-mix(in srgb, var(--ms-surface) 96%, transparent);
      color: var(--ms-text);
      box-shadow: 0 14px 34px rgba(9, 9, 11, 0.16), var(--ms-shadow-sm);
      backdrop-filter: saturate(150%) blur(14px);
    }

    :host(.net-banner-host--top) .net-banner {
      top: calc(env(safe-area-inset-top, 0px) + 76px);
      bottom: auto;
      animation: net-banner-in 200ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }

    :host(.net-banner-host--bottom) .net-banner {
      top: auto;
      bottom: var(--ms-connection-banner-bottom, calc(env(safe-area-inset-bottom, 0px) + 12px));
      animation: net-banner-in-up 200ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }

    @keyframes net-banner-in {
      from { opacity: 0; transform: translate(-50%, -10px); }
      to { opacity: 1; transform: translate(-50%, 0); }
    }

    @keyframes net-banner-in-up {
      from { opacity: 0; transform: translate(-50%, 10px); }
      to { opacity: 1; transform: translate(-50%, 0); }
    }

    .net-banner--offline { --net-tone: var(--ms-warning); --net-tone-soft: var(--ms-warning-soft); }
    .net-banner--slow { --net-tone: var(--ms-info); --net-tone-soft: var(--ms-info-soft); width: min(620px, calc(100vw - 32px)); }
    .net-banner--cache { --net-tone: var(--ms-primary-strong); --net-tone-soft: var(--ms-primary-soft); }
    .net-banner--lite { --net-tone: var(--ms-accent); --net-tone-soft: var(--ms-accent-soft); }

    .net-icon {
      display: grid;
      width: 40px;
      height: 40px;
      flex: none;
      place-items: center;
      border-radius: 12px;
      background: var(--net-tone-soft);
      color: var(--net-tone);
    }

    .net-icon mat-icon { width: 21px; height: 21px; margin: 0; font-size: 21px; }

    .net-copy {
      display: flex;
      min-width: 0;
      flex: 1;
      flex-direction: column;
      gap: 2px;
      font-size: 0.8rem;
      line-height: 1.45;
    }

    .net-kicker {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: var(--net-tone);
      font-size: 0.625rem;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .net-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
    .net-copy strong { color: var(--ms-text); font-size: 0.92rem; font-weight: 780; letter-spacing: -0.01em; line-height: 1.3; }
    .net-copy > span:not(.net-kicker):not(.net-progress) { color: var(--ms-text-muted); }
    .net-hint { display: inline-flex; align-items: flex-start; gap: 4px; color: var(--ms-warning); font-size: 0.72rem; line-height: 1.4; }
    .net-hint mat-icon { width: 13px; height: 13px; flex: none; margin-top: 1px; font-size: 13px; }

    .net-progress {
      display: block;
      width: 100%;
      height: 5px;
      margin-top: 5px;
      overflow: hidden;
      border-radius: 999px;
      background: color-mix(in srgb, var(--net-tone) 16%, var(--ms-canvas));
    }

    .net-progress > span { display: block; height: 100%; border-radius: inherit; background: var(--net-tone); transition: width 220ms ease; }
    .net-progress-label { color: var(--ms-text-muted); font-size: 0.68rem; line-height: 1.35; }

    .net-actions { display: flex; flex: none; align-items: center; gap: 6px; }
    .net-btn {
      display: inline-flex;
      min-height: 36px;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 0 11px;
      border: 1px solid var(--ms-line);
      border-radius: 9px;
      background: var(--ms-surface);
      color: var(--ms-text-muted);
      font: inherit;
      font-size: 0.74rem;
      font-weight: 700;
      white-space: nowrap;
      cursor: pointer;
      transition: border-color 140ms ease, background 140ms ease, color 140ms ease;
    }

    .net-btn:hover { border-color: var(--net-tone); color: var(--ms-text); }
    .net-btn mat-icon { width: 16px; height: 16px; margin: 0; font-size: 16px; }
    .net-btn--primary { border-color: color-mix(in srgb, var(--net-tone) 24%, var(--ms-line)); background: var(--net-tone-soft); color: var(--net-tone); }
    .net-btn--primary:hover { border-color: var(--net-tone); background: color-mix(in srgb, var(--net-tone-soft) 80%, var(--ms-surface)); }
    .net-btn--icon { display: grid; width: 36px; padding: 0; place-items: center; }
    .net-btn--icon mat-icon { width: 18px; height: 18px; font-size: 18px; }

    @media (max-width: 700px) {
      .net-banner {
        width: calc(100vw - 16px);
        gap: 10px;
        padding: 12px;
        border-radius: 18px;
      }

      :host(.net-banner-host--top) .net-banner { top: calc(env(safe-area-inset-top, 0px) + 68px); }
      .net-banner--slow { width: calc(100vw - 16px); }

      .net-icon { width: 38px; height: 38px; border-radius: 11px; }
      .net-icon mat-icon { width: 20px; height: 20px; font-size: 20px; }
      .net-copy strong { font-size: 0.9rem; }
      .net-copy > span:not(.net-kicker):not(.net-progress) { font-size: 0.78rem; }

      .net-actions { width: 100%; }
      .net-btn { min-height: 44px; flex: 1; font-size: 0.78rem; }
      .net-btn--icon { flex: 0 0 44px; width: 44px; }
      .net-banner { flex-wrap: wrap; }
    }

    @media (prefers-reduced-motion: reduce) {
      .net-banner { animation: none !important; }
      .net-progress > span { transition: none; }
    }
  `],
})
export class ConnectionBannerComponent {
  /** Host-level placement: defaults to the top edge below the app header. */
  readonly placement = input<'top' | 'bottom'>('top');

  protected readonly network = inject(NetworkStatusService);
}
