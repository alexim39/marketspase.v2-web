import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewChild,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { YouTubeApiService } from '@marketspase/shared/core/youtube/youtube-api.service';
import { ApiError, userError } from '../../../../../core/http/api-error';
import { WeeklyVideoService } from '../../../../../core/weekly-video/weekly-video.service';
import { WeeklyVideoPublic } from '../../../../../core/weekly-video/weekly-video.models';
import { WeeklyVideoFacade } from '../state/weekly-video.facade';

type PlayerState = 'idle' | 'starting' | 'ready' | 'playing' | 'ended' | 'error';

/** Verified weekly-video player with custom controls and heartbeat tracking. */
@Component({
  selector: 'async-weekly-video-player',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterModule],
  host: { '(document:visibilitychange)': 'onVisibilityChange()' },
  templateUrl: './weekly-video-player.component.html',
  styleUrls: ['./weekly-video-player.component.scss'],
})
export class WeeklyVideoPlayerComponent implements OnDestroy {
  private readonly videoApi = inject(WeeklyVideoService);
  private readonly youtube = inject(YouTubeApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly facade = inject(WeeklyVideoFacade);

  readonly video = input.required<WeeklyVideoPublic>();

  @ViewChild('playerHost') private playerHost?: ElementRef<HTMLElement>;

  protected readonly playerState = signal<PlayerState>('idle');
  protected readonly playerError = signal<string | null>(null);
  protected readonly playing = signal(false);
  protected readonly muted = signal(false);
  protected readonly captions = signal(false);
  protected readonly ended = signal(false);
  protected readonly actionBusy = signal(false);
  protected readonly sessionId = signal<string | null>(null);
  protected readonly heartbeatError = signal<string | null>(null);

  private player: any = null;
  private heartbeatTimer: number | null = null;
  private heartbeatBusy = false;
  private activeVideoId: string | null = null;

  protected readonly playerActive = computed(() => (
    this.playerState() === 'ready'
    || this.playerState() === 'playing'
    || this.playerState() === 'ended'
  ));
  protected readonly durationLabel = computed(() => this.facade.formatDuration(this.video().durationSeconds));
  protected readonly posterTitle = computed(() => {
    if (this.facade.completed()) return 'Watch the briefing again';
    if (this.facade.verifiedPercent() > 0) return 'Resume the briefing';
    return 'Watch the briefing';
  });
  protected readonly watchBadge = computed(() => (
    this.facade.completed() ? 'Verified' : `${Math.round(this.facade.verifiedPercent())}% verified`
  ));
  protected readonly percentLabel = computed(() => `${Math.round(this.facade.verifiedPercent())}%`);

  constructor() {
    effect(() => {
      const id = this.video().id;
      if (this.activeVideoId === id) return;
      this.activeVideoId = id;
      this.resetPlayer();
    });
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.destroyPlayer();
  }

  async startVideo(): Promise<void> {
    const video = this.video();
    const state = this.playerState();
    if (!video || this.actionBusy() || (state !== 'idle' && state !== 'error')) return;
    this.actionBusy.set(true);
    this.playerError.set(null);
    this.playerState.set('starting');
    try {
      const response = await firstValueFrom(this.videoApi.startWatch(video.id));
      const start = response.data;
      if (!start?.sessionId) throw new Error('The watch session was not created.');
      this.sessionId.set(start.sessionId);
      if (start.progress) this.facade.applyProgress(start.progress);
      this.facade.applyViewCount(start.video?.viewCount);
      await this.createPlayer(video, start.progress?.lastPositionSeconds ?? 0);
    } catch (err) {
      this.playerState.set('error');
      this.playerError.set(userError(err as ApiError));
    } finally {
      this.actionBusy.set(false);
    }
  }

  protected togglePlay(): void {
    if (!this.player) return;
    try {
      const state = this.player.getPlayerState();
      if (state === 1) {
        this.player.pauseVideo();
        this.playing.set(false);
        this.sendHeartbeat();
      } else {
        this.player.playVideo();
        this.playing.set(true);
        this.playerState.set('playing');
      }
    } catch {
      this.playerError.set('The player is not ready yet.');
    }
  }

  protected toggleMute(): void {
    if (!this.player) return;
    try {
      if (this.player.isMuted()) {
        this.player.unMute();
        this.muted.set(false);
      } else {
        this.player.mute();
        this.muted.set(true);
      }
    } catch {
      // ignore a player that is not ready
    }
  }

  protected toggleCaptions(): void {
    if (!this.player) return;
    try {
      const next = !this.captions();
      this.player.setOption('captions', 'track', next ? { languageCode: 'en' } : {});
      this.captions.set(next);
    } catch {
      this.playerError.set('Captions are not available for this video.');
    }
  }

  protected toggleFullscreen(): void {
    try {
      const iframe = this.player?.getIframe?.() as HTMLIFrameElement | undefined;
      if (!iframe) return;
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else {
        void iframe.requestFullscreen?.();
      }
    } catch {
      // fullscreen can be blocked by the browser
    }
  }

  protected replay(): void {
    if (!this.player) return;
    try {
      this.ended.set(false);
      this.playerState.set('ready');
      this.player.seekTo(0, true);
      this.player.playVideo();
      this.playing.set(true);
    } catch {
      this.playerError.set('The player is not ready yet.');
    }
  }

  protected onVisibilityChange(): void {
    if (document.visibilityState !== 'hidden' || !this.player) return;
    try {
      if (this.player.getPlayerState() === 1) {
        this.player.pauseVideo();
        this.playing.set(false);
        this.sendHeartbeat(undefined, false);
      }
    } catch {
      // ignore
    }
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (!this.playerActive() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase() ?? '';
    if (target?.isContentEditable || ['input', 'textarea', 'select', 'button', 'a'].includes(tag)) return;
    if (event.code === 'Space') {
      event.preventDefault();
      this.togglePlay();
    } else if (event.key.toLowerCase() === 'm') {
      this.toggleMute();
    } else if (event.key.toLowerCase() === 'f') {
      this.toggleFullscreen();
    }
  }

  private async createPlayer(video: WeeklyVideoPublic, resumeAt: number): Promise<void> {
    const host = this.playerHost?.nativeElement;
    if (!host) throw new Error('Player host is not ready.');
    this.clearTimers();
    this.destroyPlayer();
    host.innerHTML = '';
    const mount = document.createElement('div');
    mount.style.width = '100%';
    mount.style.height = '100%';
    host.appendChild(mount);
    this.player = await this.youtube.createPlayer(mount, {
      videoId: video.youtubeId,
      width: '100%',
      height: '100%',
      host: 'https://www.youtube-nocookie.com',
      playerVars: {
        controls: 0,
        disablekb: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: (event: any) => {
          this.player = event.target;
          this.playerState.set('ready');
          try {
            this.player.setPlaybackRate(1);
            if (resumeAt > 0 && resumeAt < video.durationSeconds - 1) {
              this.player.seekTo(resumeAt, true);
            }
            this.player.playVideo();
            this.playing.set(true);
          } catch {
            // browser autoplay policies may keep the player paused
          }
          this.startTimers();
        },
        onStateChange: (event: any) => {
          const state = Number(event.data);
          if (state === 1) {
            this.playerState.set('playing');
            this.playing.set(true);
            this.ended.set(false);
          } else if (state === 2 || state === 3 || state === 5) {
            this.playing.set(false);
          } else if (state === 0) {
            this.playing.set(false);
            this.ended.set(true);
            this.playerState.set('ended');
            this.sendHeartbeat(video.durationSeconds, true, true);
          }
        },
        onError: () => {
          this.playerState.set('error');
          this.playerError.set('YouTube could not play this video. It may not allow embedding. Contact support.');
        },
      },
    });
  }

  private startTimers(): void {
    this.clearTimers();
    this.heartbeatTimer = window.setInterval(() => this.sendHeartbeat(), 10000);
  }

  private clearTimers(): void {
    if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  private sendHeartbeat(
    positionOverride?: number,
    playingOverride?: boolean,
    visibleOverride?: boolean,
  ): void {
    const video = this.video();
    const sessionId = this.sessionId();
    if (!video || !sessionId || !this.player) return;
    if (this.heartbeatBusy) {
      if (visibleOverride === true && playingOverride === true) {
        window.setTimeout(() => this.sendHeartbeat(positionOverride, playingOverride, visibleOverride), 1200);
      }
      return;
    }
    let position = positionOverride;
    let playing = playingOverride;
    try {
      position = position ?? (Number(this.player.getCurrentTime()) || 0);
      playing = playing ?? (this.player.getPlayerState() === 1);
    } catch {
      return;
    }
    this.heartbeatBusy = true;
    this.videoApi.heartbeat(video.id, {
      sessionId,
      positionSeconds: Math.max(0, Math.round((position ?? 0) * 10) / 10),
      playing: playing === true,
      visible: visibleOverride ?? (document.visibilityState !== 'hidden' && !this.ended()),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.heartbeatBusy = false;
        this.heartbeatError.set(null);
        if (response.data) this.facade.applyProgress(response.data);
      },
      error: () => {
        this.heartbeatBusy = false;
        this.heartbeatError.set('Watch progress could not be saved. Check your connection.');
      },
    });
  }

  private resetPlayer(): void {
    this.clearTimers();
    this.destroyPlayer();
    this.playerState.set('idle');
    this.playerError.set(null);
    this.playing.set(false);
    this.muted.set(false);
    this.captions.set(false);
    this.ended.set(false);
    this.sessionId.set(null);
    this.heartbeatError.set(null);
    this.heartbeatBusy = false;
  }

  private destroyPlayer(): void {
    try {
      this.player?.destroy?.();
    } catch {
      // ignore a player that is already gone
    }
    this.player = null;
  }
}
